import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRecentMedia, getIgAuth, tokenKind } from "../src/instagram";

function memKv() {
  const m = new Map<string, string>();
  return {
    get: async (k: string, t?: string) => (m.has(k) ? (t === "json" ? JSON.parse(m.get(k)!) : m.get(k)) : null),
    put: async (k: string, v: string) => void m.set(k, v),
  } as any;
}
type Route = (url: URL) => unknown;
function mockFetch(routes: Record<string, Route>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: string) => {
    const url = new URL(input);
    calls.push(url.origin + url.pathname);
    const key = Object.keys(routes).find((k) => (url.host + url.pathname).endsWith(k));
    if (!key) return new Response("not found", { status: 404 });
    return new Response(JSON.stringify(routes[key](url)), { status: 200 });
  });
  return calls;
}
const env = (extra: Record<string, string> = {}) => ({ STATE: memKv(), IG_ACCESS_TOKEN: "", ...extra }) as any;

afterEach(() => vi.unstubAllGlobals());

describe("tokenKind", () => {
  it("EAA は Facebookログイン、それ以外は Instagramログイン", () => {
    expect(tokenKind("EAAxxxx")).toBe("facebook");
    expect(tokenKind("IGAAxxxx")).toBe("instagram");
  });
});

describe("EAAトークン", () => {
  it("長期トークンに交換し、Instagramとつながったページのページトークンで投稿を読む", async () => {
    const calls = mockFetch({
      "/oauth/access_token": (u) => {
        expect(u.searchParams.get("fb_exchange_token")).toBe("EAAshort");
        return { access_token: "EAAlong" };
      },
      "/me/accounts": (u) => {
        expect(u.searchParams.get("access_token")).toBe("EAAlong");
        return {
          data: [
            { id: "p0", name: "別ページ", access_token: "EAApage0" },
            { id: "p1", name: "TIE COFFEE", access_token: "EAApage1", instagram_business_account: { id: "1784", username: "tiecoffee.kikkake" } },
          ],
        };
      },
      "/1784/media": (u) => {
        expect(u.searchParams.get("access_token")).toBe("EAApage1");
        return { data: [{ id: "m1", permalink: "https://www.instagram.com/p/x/" }] };
      },
    });
    const e = env({ IG_ACCESS_TOKEN: "EAAshort", FB_APP_ID: "1", FB_APP_SECRET: "s" });
    const media = await fetchRecentMedia(e);
    expect(media[0].id).toBe("m1");
    expect(calls.every((c) => c.startsWith("https://graph.facebook.com"))).toBe(true);

    // 2回目以降は保存したページトークンを使い、交換し直さない
    const n = calls.length;
    await fetchRecentMedia(e);
    expect(calls.slice(n).map((c) => c.split("/").pop())).toEqual(["media"]);
  });

  it("ページトークンが直接登録されていても動く", async () => {
    mockFetch({
      "/me/accounts": () => ({ data: [] }),
      "/me": () => ({ instagram_business_account: { id: "1784" } }),
    });
    const auth = await getIgAuth(env({ IG_ACCESS_TOKEN: "EAApage" }));
    expect(auth).toMatchObject({ kind: "facebook", token: "EAApage", igUserId: "1784" });
  });

  it("Instagramとつながったページがなければ分かりやすいエラー", async () => {
    mockFetch({ "/me/accounts": () => ({ data: [] }), "/me": () => ({}) });
    await expect(getIgAuth(env({ IG_ACCESS_TOKEN: "EAAx" }))).rejects.toThrow("Instagramアカウントが見つかりません");
  });

  it("トークンを登録し直したら、古い保存内容は使わない", async () => {
    mockFetch({ "/me/accounts": () => ({ data: [] }), "/me": (u) => ({ instagram_business_account: { id: u.searchParams.get("access_token") } }) });
    const e = env({ IG_ACCESS_TOKEN: "EAAold" });
    expect((await getIgAuth(e)).igUserId).toBe("EAAold");
    e.IG_ACCESS_TOKEN = "EAAnew";
    expect((await getIgAuth(e)).igUserId).toBe("EAAnew");
  });
});

describe("IGAAトークン", () => {
  it("延長してから graph.instagram.com で投稿を読む", async () => {
    const calls = mockFetch({
      "/refresh_access_token": () => ({ access_token: "IGAAnew" }),
      "/me/media": (u) => {
        expect(u.searchParams.get("access_token")).toBe("IGAAnew");
        return { data: [{ id: "m1" }] };
      },
    });
    await fetchRecentMedia(env({ IG_ACCESS_TOKEN: "IGAAold" }));
    expect(calls.every((c) => c.startsWith("https://graph.instagram.com"))).toBe(true);
  });
});

describe("EAAトークン + IG_USER_ID", () => {
  it("IDが指定されていれば、ページ検出をせずにそのアカウントを使う", async () => {
    const calls = mockFetch({
      "/1784": () => ({ id: "1784", username: "tiecoffee.kikkake" }),
      "/1784/media": () => ({ data: [{ id: "m1" }] }),
    });
    const e = env({ IG_ACCESS_TOKEN: "EAAsystem", IG_USER_ID: "1784", FB_APP_ID: "1", FB_APP_SECRET: "s" });
    expect(await getIgAuth(e)).toMatchObject({ kind: "facebook", token: "EAAsystem", igUserId: "1784", username: "tiecoffee.kikkake" });
    expect((await fetchRecentMedia(e))[0].id).toBe("m1");
    expect(calls.some((c) => c.includes("accounts") || c.includes("oauth"))).toBe(false);
  });
});
