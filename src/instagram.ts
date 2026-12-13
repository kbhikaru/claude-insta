import type { Env, IgMedia } from "./types";

/**
 * Instagramの投稿を読むための認証。次の2種類のトークンに対応する。
 *
 * - IGAA… : Instagramログイン方式（graph.instagram.com）
 *     60日有効。週1回自動で延長する。
 * - EAA…  : Facebookログイン方式（graph.facebook.com）
 *     InstagramとつながったFacebookページ経由で投稿を読む。
 *     FB_APP_ID / FB_APP_SECRET があれば、短期トークンを「期限なしのページトークン」に交換して保存する。
 */

const IG_GRAPH = "https://graph.instagram.com";
const FB_GRAPH = "https://graph.facebook.com";
const AUTH_KEY = "ig:auth";
const IG_REFRESH_EVERY_MS = 7 * 24 * 60 * 60 * 1000;

const MEDIA_FIELDS = [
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

export type TokenKind = "instagram" | "facebook";

export interface IgAuth {
  kind: TokenKind;
  token: string;
  /** facebook方式のときのInstagramビジネスアカウントID */
  igUserId?: string;
  username?: string;
  refreshedAt: number;
  /** 元になった IG_ACCESS_TOKEN の指紋。登録し直されたら作り直す */
  source: string;
}

export function tokenKind(token: string): TokenKind {
  return token.startsWith("EAA") ? "facebook" : "instagram";
}

async function fingerprint(token: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(buf).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fbUrl(env: Env, path: string, params: Record<string, string>): string {
  const v = env.GRAPH_API_VERSION ? `/${env.GRAPH_API_VERSION}` : "";
  return `${FB_GRAPH}${v}/${path}?${new URLSearchParams(params)}`;
}

async function getJson<T>(url: string, label: string): Promise<T> {
  const res = await fetch(url);
  const text = await res.text();
  if (!res.ok) throw new Error(`${label} エラー ${res.status}: ${text}`);
  return JSON.parse(text) as T;
}

// ---------- Instagramログイン方式（IGAA…） ----------

async function refreshInstagramToken(token: string): Promise<string> {
  const url = `${IG_GRAPH}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url);
  if (!res.ok) {
    console.warn("Instagramトークンの延長に失敗", res.status, await res.text());
    return token;
  }
  return ((await res.json()) as { access_token: string }).access_token;
}

// ---------- Facebookログイン方式（EAA…） ----------

interface FbPage {
  id: string;
  name: string;
  access_token?: string;
  instagram_business_account?: { id: string; username?: string };
}

/** 短期ユーザートークン → 長期ユーザートークン（アプリIDとシークレットが必要） */
async function exchangeLongLived(env: Env, token: string): Promise<string> {
  const data = await getJson<{ access_token: string }>(
    fbUrl(env, "oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: env.FB_APP_ID!,
      client_secret: env.FB_APP_SECRET!,
      fb_exchange_token: token,
    }),
    "Facebook長期トークン交換",
  );
  return data.access_token;
}

/**
 * EAAトークンから、InstagramビジネスアカウントIDと、投稿を読むためのトークンを決める。
 * ユーザートークンなら、Instagramとつながったページのページトークンを使う
 * （長期ユーザートークンから得たページトークンは期限なし）。
 */
export async function resolveFacebookAuth(env: Env, token: string): Promise<Omit<IgAuth, "refreshedAt" | "source">> {
  // 失敗したときに原因が分かるよう、各段階の結果を記録する（トークン自体は記録しない）
  const diag: string[] = [];
  const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

  // InstagramアカウントIDが指定されていれば、そのまま使う
  // （ビジネス設定の「システムユーザー」トークンは期限なしで、Facebookページ経由の検出ができないことがある）
  const igUserId = env.IG_USER_ID?.trim();
  if (igUserId) {
    const me = await getJson<{ id: string; username?: string }>(
      fbUrl(env, igUserId, { fields: "id,username", access_token: token }),
      `InstagramアカウントID ${igUserId} の確認`,
    );
    return { kind: "facebook", token, igUserId: me.id, username: me.username };
  }

  let userToken = token;
  if (env.FB_APP_ID && env.FB_APP_SECRET) {
    try {
      userToken = await exchangeLongLived(env, token);
      diag.push("長期トークンへの交換: 成功");
    } catch (e) {
      diag.push(`長期トークンへの交換: 失敗（${msg(e)}）`);
    }
    try {
      const d = await getJson<{ data: { is_valid?: boolean; type?: string; scopes?: string[]; expires_at?: number; error?: { message?: string } } }>(
        fbUrl(env, "debug_token", { input_token: userToken, access_token: `${env.FB_APP_ID}|${env.FB_APP_SECRET}` }),
        "トークン診断",
      );
      const x = d.data;
      const exp = x.expires_at ? new Date(x.expires_at * 1000).toISOString() : "期限なし";
      diag.push(`トークン診断: 有効=${x.is_valid} 種類=${x.type} 期限=${exp} 権限=[${(x.scopes ?? []).join(", ")}]${x.error?.message ? ` エラー=${x.error.message}` : ""}`);
    } catch (e) {
      diag.push(`トークン診断: 失敗（${msg(e)}）`);
    }
  } else {
    diag.push("FB_APP_ID / FB_APP_SECRET 未登録のため交換なし");
  }

  let pages: FbPage[] = [];
  try {
    pages = (
      await getJson<{ data: FbPage[] }>(
        fbUrl(env, "me/accounts", { fields: "id,name,access_token,instagram_business_account{id,username}", limit: "100", access_token: userToken }),
        "Facebookページ一覧",
      )
    ).data;
    diag.push(
      `Facebookページ: ${pages.length}件 [${pages.map((p) => `${p.name}${p.instagram_business_account ? `→@${p.instagram_business_account.username ?? p.instagram_business_account.id}` : "（Instagram未リンク）"}`).join(", ")}]`,
    );
  } catch (e) {
    diag.push(`Facebookページ一覧: 失敗（${msg(e)}）`);
  }

  const want = env.IG_USERNAME?.replace(/^@/, "").toLowerCase();
  const linked = pages.filter((p) => p.instagram_business_account);
  const page = (want && linked.find((p) => p.instagram_business_account?.username?.toLowerCase() === want)) || linked[0];
  if (page?.instagram_business_account) {
    console.log("Instagram接続の診断", diag.join(" / "));
    return {
      kind: "facebook",
      token: page.access_token ?? userToken,
      igUserId: page.instagram_business_account.id,
      username: page.instagram_business_account.username,
    };
  }

  // ページトークンそのものが登録されている場合
  try {
    const me = await getJson<{ id: string; name?: string; instagram_business_account?: { id: string; username?: string } }>(
      fbUrl(env, "me", { fields: "id,name,instagram_business_account{id,username}", access_token: userToken }),
      "トークンの持ち主",
    );
    if (me.instagram_business_account) {
      return { kind: "facebook", token: userToken, igUserId: me.instagram_business_account.id, username: me.instagram_business_account.username };
    }
    diag.push(`トークンの持ち主: ${me.name ?? me.id}`);
  } catch (e) {
    diag.push(`トークンの持ち主: 取得失敗（${msg(e)}）`);
  }

  throw new Error(`EAAトークンからInstagramアカウントが見つかりません。診断: ${diag.join(" / ")}`);
}

// ---------- 共通 ----------

/** 使えるトークンを返す。必要に応じて延長・交換し、KVに保存する */
export async function getIgAuth(env: Env): Promise<IgAuth> {
  const source = env.IG_ACCESS_TOKEN?.trim();
  if (!source) throw new Error("IG_ACCESS_TOKEN が未設定です");
  const fp = await fingerprint(source);
  const stored = await env.STATE.get<IgAuth>(AUTH_KEY, "json");
  const usable = stored && stored.source === fp ? stored : undefined;

  if (tokenKind(source) === "facebook") {
    if (usable) return usable;
    const auth: IgAuth = { ...(await resolveFacebookAuth(env, source)), refreshedAt: Date.now(), source: fp };
    await env.STATE.put(AUTH_KEY, JSON.stringify(auth));
    return auth;
  }

  if (usable && Date.now() - usable.refreshedAt < IG_REFRESH_EVERY_MS) return usable;
  const token = await refreshInstagramToken(usable?.token ?? source);
  const auth: IgAuth = { kind: "instagram", token, refreshedAt: Date.now(), source: fp };
  await env.STATE.put(AUTH_KEY, JSON.stringify(auth));
  return auth;
}

/** 自社アカウントの最新投稿を新しい順に取得（どちらのトークンでも同じ形で返る） */
export async function fetchRecentMedia(env: Env, limit = 10): Promise<IgMedia[]> {
  const auth = await getIgAuth(env);
  const params = { fields: MEDIA_FIELDS, limit: String(limit), access_token: auth.token };
  const url =
    auth.kind === "facebook" ? fbUrl(env, `${auth.igUserId}/media`, params) : `${IG_GRAPH}/me/media?${new URLSearchParams(params)}`;
  const data = await getJson<{ data: IgMedia[] }>(url, "Instagram投稿の取得");
  return data.data ?? [];
}
