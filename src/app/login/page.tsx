import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <main className="login-wrap">
      <div className="login-card">
        <h1>產品研發資料庫</h1>
        <p className="muted" style={{ fontSize: "0.9231rem" }}>僅限公司內部人員。帳號由管理員開通。</p>
        <LoginForm next={next ?? "/"} />
      </div>
    </main>
  );
}
