"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { signIn, signInWithGoogle, type LoginState } from "./actions";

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
      <p className="login-links"><Link href="/login/forgot">忘記密碼？</Link></p>

      <div className="login-divider"><span>或</span></div>

      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <GoogleButton />
      </form>
    </>
  );
}

function GoogleButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn google-btn" disabled={pending}>
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {pending ? "前往 Google…" : "用 Google 帳號登入"}
    </button>
  );
}
