import type { Env, LocalPost } from "./types";

/** OAuthのリフレッシュトークンからGoogleのアクセストークンを得る */
export async function getGoogleAccessToken(env: Env): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Google トークン取得エラー ${res.status}: ${await res.text()}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

/** Googleビジネスプロフィールに投稿を作成（Business Profile API v4 localPosts.create） */
export async function createLocalPost(env: Env, accessToken: string, post: LocalPost): Promise<{ name: string; searchUrl?: string }> {
  const url = `https://mybusiness.googleapis.com/v4/accounts/${env.GBP_ACCOUNT_ID}/locations/${env.GBP_LOCATION_ID}/localPosts`;
  const res = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify(post),
  });
  if (!res.ok) throw new Error(`Googleビジネスプロフィール投稿エラー ${res.status}: ${await res.text()}`);
  return (await res.json()) as { name: string; searchUrl?: string };
}
