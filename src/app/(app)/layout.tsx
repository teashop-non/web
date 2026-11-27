import Link from "next/link";
import { canEdit, requireUser } from "@/lib/auth";
import { getBrands } from "@/lib/queries/catalog";
import { signOut } from "@/app/login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [profile, brands] = await Promise.all([requireUser(), getBrands()]);

  return (
    <>
      <header className="topbar">
        <nav className="container">
          <strong>產品研發資料庫</strong>
          {brands.map((b) => (
            <Link key={b.id} href={`/${b.slug}`}>{b.name}</Link>
          ))}
          <Link href="/ingredients">原料庫</Link>
          <span style={{ marginLeft: "auto" }} className="muted">
            {profile.display_name ?? profile.email} · {canEdit(profile) ? "編輯者" : "瀏覽者"}
          </span>
          <form action={signOut}>
            <button className="btn btn-ghost">登出</button>
          </form>
        </nav>
      </header>
      {children}
    </>
  );
}
