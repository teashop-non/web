"use client";

import { useActionState } from "react";
import { updatePassword, type LoginState } from "@/app/login/actions";

export default function UpdatePasswordPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(updatePassword, {});
  return (
    <main className="login-wrap">
      <div className="login-card">
      <h1>設定密碼</h1>
      <form action={action} className="form">
        <input className="form-input" name="password" type="password" placeholder="新密碼 (至少 8 碼)" autoComplete="new-password" required />
        {state.error && <p className="error">{state.error}</p>}
        <button className="btn primary" style={{ padding: "9px 14px" }} disabled={pending}>儲存</button>
      </form>
      </div>
    </main>
  );
}
