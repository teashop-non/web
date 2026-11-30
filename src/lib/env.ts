/*
 * Supabase 連線設定。
 * Vercel 的 Supabase 整合可能給不同名稱 (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_URL、
 * ANON_KEY / PUBLISHABLE_KEY)，next.config.ts 會在 build 時統一成 NEXT_PUBLIC_* 兩個。
 * 用函式讀取 (不在 import 時讀)，缺設定時 build 不會失敗，只有實際連線時才報錯。
 */
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

// NEXT_PUBLIC_* 必須以字面寫出，Next.js 才會替換進 client bundle
export function supabaseUrl(): string {
  return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function supabaseKey(): string {
  return required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
