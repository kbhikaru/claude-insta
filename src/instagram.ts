import type { Env, IgMedia } from "./types";

const GRAPH = "https://graph.instagram.com";
const TOKEN_KEY = "ig:token";
const REFRESH_EVERY_MS = 7 * 24 * 60 * 60 * 1000; // 長期トークン(60日)を週1で更新

const FIELDS = [
  "id",
  "caption",
  "media_type",
  "media_product_type",
  "media_url",
  "thumbnail_url",
  "permalink",
  "timestamp",
  "children{id,media_type,media_url,thumbnail_url}",
].join(",");

interface StoredToken {
  token: string;
  refreshedAt: number;
}

/**
 * Instagramの長期アクセストークンを取得する。
 * 60日で失効するため、KVに保存しつつ定期的に自動更新する。
 */
export async function getIgToken(env: Env): Promise<string> {
  const stored = await env.STATE.get<StoredToken>(TOKEN_KEY, "json");
  const current = stored?.token ?? env.IG_ACCESS_TOKEN;
  if (!current) throw new Error("IG_ACCESS_TOKEN が未設定です");

  if (stored && Date.now() - stored.refreshedAt < REFRESH_EVERY_MS) return current;

  const url = `${GRAPH}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(current)}`;
  const res = await fetch(url);
  if (!res.ok) {
    // 更新に失敗しても、現在のトークンがまだ有効なら処理は続ける
    console.warn("Instagramトークンの更新に失敗", res.status, await res.text());
    return current;
  }
  const data = (await res.json()) as { access_token: string };
  await env.STATE.put(TOKEN_KEY, JSON.stringify({ token: data.access_token, refreshedAt: Date.now() }));
  return data.access_token;
}

/** 自社アカウントの最新投稿を新しい順に取得 */
export async function fetchRecentMedia(env: Env, limit = 10): Promise<IgMedia[]> {
  const token = await getIgToken(env);
  const url = `${GRAPH}/me/media?fields=${encodeURIComponent(FIELDS)}&limit=${limit}&access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Instagram API エラー ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { data: IgMedia[] };
  return data.data ?? [];
}
