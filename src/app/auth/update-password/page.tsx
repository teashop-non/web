"use client";

import { useActionState } from "react";
import { updatePassword, type LoginState } from "@/app/login/actions";

export default function UpdatePasswordPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(updatePassword, {});
  return (
    <main className="container" style={{ paddingTop: 96 }}>
      <h1>設定密碼</h1>
      <form action={action} className="form">
        <input name="password" type="password" placeholder="新密碼 (至少 8 碼)" autoComplete="new-password" required />
        {state.error && <p className="error">{state.error}</p>}
        <button className="btn" disabled={pending}>儲存</button>
      </form>
    </main>
  );
}
