import { describe, expect, it } from "vitest";
import { MAX_ATTEMPTS, syncOnce } from "../src/sync";
import type { IgMedia, LocalPost } from "../src/types";

function memKv() {
  const m = new Map<string, string>();
  return {
    map: m,
    get: async (k: string) => m.get(k) ?? null,
    put: async (k: string, v: string) => void m.set(k, v),
  } as any;
}
const media = (id: string, ts: string, extra: Partial<IgMedia> = {}): IgMedia => ({
  id,
  caption: `post ${id}`,
  media_type: "IMAGE",
  media_url: `https://cdn.example/${id}.jpg`,
  permalink: `https://www.instagram.com/p/${id}/`,
  timestamp: ts,
  ...extra,
});

describe("syncOnce", () => {
  it("初回は既存投稿を記録するだけで、2回目以降に新着だけを古い順に投稿する", async () => {
    const kv = memKv();
    const posted: LocalPost[] = [];
    let feed = [media("1", "2026-12-01")];
    const deps = { kv, fetchMedia: async () => feed, publish: async (p: LocalPost) => (posted.push(p), `post-${posted.length}`) };

    const first = await syncOnce(deps);
    expect(first.initialized).toBe(true);
    expect(posted).toHaveLength(0);

    feed = [media("3", "2026-12-03"), media("2", "2026-12-02"), media("1", "2026-12-01")];
    const second = await syncOnce(deps);
    expect(second.posted.map((p) => p.igId)).toEqual(["2", "3"]);
    expect(posted.map((p) => p.callToAction?.url)).toEqual(["https://www.instagram.com/p/2/", "https://www.instagram.com/p/3/"]);

    expect((await syncOnce(deps)).posted).toHaveLength(0); // 二重投稿しない
  });

  it("失敗した投稿は再試行し、上限回数で諦める。ストーリーズは対象外", async () => {
    const kv = memKv();
    await kv.put("init", "x");
    const feed = [media("1", "2026-12-01"), media("s", "2026-12-02", { media_product_type: "STORY" })];
    const deps = { kv, fetchMedia: async () => feed, publish: async () => { throw new Error("boom"); } };
    for (let i = 0; i < MAX_ATTEMPTS; i++) expect((await syncOnce(deps)).failed).toHaveLength(1);
    const last = await syncOnce(deps);
    expect(last.failed).toHaveLength(0);
    expect(last.skipped).toEqual(["1", "s"]);
  });
});
