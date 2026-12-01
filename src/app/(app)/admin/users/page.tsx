import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { requireUser } from "@/lib/auth";
import { getBrands } from "@/lib/queries/catalog";
import { createClient } from "@/lib/supabase/server";
import { UsersEditor } from "./users-editor";

/** 使用者與權限 (只有管理員看得到) */
export default async function UsersPage({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  if (me.role !== "admin") redirect("/?denied=1");
  const brands = await getBrands();
  const brand = brands.find((b) => b.slug === sp.brand) ?? brands[0];

  // 不快取: 角色改完要馬上看到
  const supabase = await createClient();
  const { data: users, error } = await supabase
    .from("profiles")
    .select("id, email, display_name, role, created_at")
    .order("created_at");
  if (error) throw error;

  return (
    <Shell brandSlug={brand.slug} tab="admin">
      <BackLink href={`/${brand.slug}`} label={brand.name} />
      <div className="crumbs">
        <Link href={`/${brand.slug}`}>{brand.name}</Link> / 使用者與權限
      </div>
      <div className="page-head">
        <div>
          <div className="page-title">使用者與權限</div>
          <div className="page-sub">{users.length} 個帳號 · 改完角色立即生效</div>
        </div>
      </div>
      <UsersEditor users={users} meId={me.id} />
      <div className="form-section">
        <div className="form-section-title">怎麼新增同事</div>
        <ol className="block-text" style={{ paddingLeft: 18, lineHeight: 1.9 }}>
          <li>到 Supabase → Authentication → Users，按「Invite user」輸入同事的 email。</li>
          <li>同事收到信、點連結設定密碼後，就會出現在上面的清單（預設是瀏覽者）。</li>
          <li>回到這頁把他改成「編輯者」或「管理員」。</li>
        </ol>
      </div>
    </Shell>
  );
}
