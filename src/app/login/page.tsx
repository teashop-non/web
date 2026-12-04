import { LoginForm } from "./login-form";

const ERRORS: Record<string, string> = {
  link: "連結已失效或已經用過。忘記密碼的話請重新申請，並用同一個瀏覽器開啟信中連結。",
  google: "Google 登入失敗，請再試一次。",
  not_invited: "這個 Google 帳號還沒開通。請用公司 email 的 Google 帳號，或請管理員先邀請你。",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const message = error ? (ERRORS[error] ?? ERRORS.google) : null;
  return (
    <main className="login-wrap">
      <div className="login-card">
        <h1>產品研發資料庫</h1>
        <p className="muted" style={{ fontSize: "0.9231rem" }}>僅限公司內部人員。帳號由管理員開通。</p>
        {message && <p className="error" style={{ marginTop: 12 }}>{message}</p>}
        <LoginForm next={next ?? "/"} />
      </div>
    </main>
  );
}
