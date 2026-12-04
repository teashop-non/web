"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, type ResetState } from "../actions";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<ResetState, FormData>(requestPasswordReset, {});
  return (
    <main className="login-wrap">
      <div className="login-card">
        <h1>設定密碼/忘記密碼</h1>
        {state.sent ? (
          <>
            <p className="notice" style={{ marginTop: 18 }}>
              如果這個 email 有帳號，重設密碼信已經寄出。請到信箱點信中連結，設定新密碼。
            </p>
            <p className="muted" style={{ fontSize: "0.9231rem" }}>
              請用現在這個瀏覽器開啟連結。幾分鐘內沒收到，請看垃圾郵件匣，或聯絡管理員。
            </p>
          </>
        ) : (
          <>
            <p className="muted" style={{ fontSize: "0.9231rem" }}>輸入登入用的公司 email，我們會寄重設密碼連結給你。</p>
            <form action={action} className="form">
              <input className="form-input" name="email" type="email" placeholder="公司 email" autoComplete="email" required />
              {state.error && <p className="error">{state.error}</p>}
              <button className="btn primary" style={{ padding: "9px 14px" }} disabled={pending}>
                {pending ? "寄送中…" : "寄重設密碼信"}
              </button>
            </form>
          </>
        )}
        <p className="login-links"><Link href="/login">← 回登入</Link></p>
      </div>
    </main>
  );
}
