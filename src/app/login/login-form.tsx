"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="form">
      <input type="hidden" name="next" value={next} />
      <input name="email" type="email" placeholder="公司 email" autoComplete="email" required />
      <input name="password" type="password" placeholder="密碼" autoComplete="current-password" required />
      {state.error && <p className="error">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "登入中…" : "登入"}</button>
    </form>
  );
}
