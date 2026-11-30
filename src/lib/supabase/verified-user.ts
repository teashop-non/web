/**
 * middleware 驗證過的使用者 id，透過這個 request header 交給 Server Component，
 * 頁面就不用再向 Supabase Auth 驗證一次 (省一趟網路往返)。
 * middleware 會先刪掉外部送進來的同名 header；Server 端另外比對 cookie 裡 token 的 sub 才採用。
 */
export const VERIFIED_USER_HEADER = "x-verified-user-id";

/** 讀出 JWT 的 sub (不驗證簽章，只用來和 middleware 驗證過的結果比對) */
export function jwtSub(token: string | undefined): string | null {
  const payload = token?.split(".")[1];
  if (!payload) return null;
  try {
    const json = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof json.sub === "string" ? json.sub : null;
  } catch {
    return null;
  }
}
