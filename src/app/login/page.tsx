import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <main className="container" style={{ paddingTop: 96 }}>
      <h1>產品研發資料庫</h1>
      <p className="muted">僅限公司內部人員。帳號由管理員開通。</p>
      <LoginForm next={next ?? "/"} />
    </main>
  );
}
