"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <>
      <form action={action} className="form">
        <input type="hidden" name="next" value={next} />
        <input className="form-input" name="email" type="email" placeholder="公司 email" autoComplete="email" required />
        <input className="form-input" name="password" type="password" placeholder="密碼" autoComplete="current-password" required />
        {state.error && <p className="error">{state.error}</p>}
        <button className="btn primary" style={{ padding: "9px 14px" }} disabled={pending}>{pending ? "登入中…" : "登入"}</button>
      </form>
      <p className="login-links"><Link href="/login/forgot">設定密碼/忘記密碼</Link></p>
    </>
  );
}
