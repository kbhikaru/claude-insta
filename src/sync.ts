import { buildLocalPost, isEligible } from "./transform";
import type { IgMedia, LocalPost } from "./types";

export const MAX_ATTEMPTS = 5;
const INIT_KEY = "init";

export interface SyncDeps {
  kv: Pick<KVNamespace, "get" | "put">;
  fetchMedia: () => Promise<IgMedia[]>;
  /** Googleへ投稿し、作成された投稿名を返す */
  publish: (post: LocalPost) => Promise<string>;
  ctaAction?: string;
  dryRun?: boolean;
}

export interface SyncResult {
  initialized: boolean;
  posted: { igId: string; gbpPost: string }[];
  failed: { igId: string; error: string; attempts: number }[];
  skipped: string[];
}

/**
 * 新着のInstagram投稿をGoogleビジネスプロフィールへ転載する。
 * - 初回実行時は既存の投稿を「転載済み」として記録するだけ（過去分を一気に流さない）
 * - 失敗した投稿は次回以降に再試行し、MAX_ATTEMPTS回で諦める
 */
export async function syncOnce(deps: SyncDeps): Promise<SyncResult> {
  const result: SyncResult = { initialized: false, posted: [], failed: [], skipped: [] };
  const media = await deps.fetchMedia();

  if (!(await deps.kv.get(INIT_KEY))) {
    for (const m of media) await deps.kv.put(`done:${m.id}`, JSON.stringify({ baseline: true, at: new Date().toISOString() }));
    await deps.kv.put(INIT_KEY, new Date().toISOString());
    result.initialized = true;
    result.skipped = media.map((m) => m.id);
    return result;
  }

  // 古い順に投稿して、Google側の並びもInstagramと同じにする
  const ordered = [...media].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  for (const m of ordered) {
    if (await deps.kv.get(`done:${m.id}`)) continue;
    if (!isEligible(m)) {
      result.skipped.push(m.id);
      continue;
    }
    const attempts = Number((await deps.kv.get(`fail:${m.id}`)) ?? 0);
    if (attempts >= MAX_ATTEMPTS) {
      result.skipped.push(m.id);
      continue;
    }

    const post = buildLocalPost(m, deps.ctaAction);
    if (deps.dryRun) {
      console.log("[DRY_RUN] 投稿内容", m.permalink, JSON.stringify(post));
      result.skipped.push(m.id);
      continue;
    }
    try {
      const name = await deps.publish(post);
      await deps.kv.put(`done:${m.id}`, JSON.stringify({ gbpPost: name, permalink: m.permalink, at: new Date().toISOString() }));
      result.posted.push({ igId: m.id, gbpPost: name });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      await deps.kv.put(`fail:${m.id}`, String(attempts + 1));
      result.failed.push({ igId: m.id, error, attempts: attempts + 1 });
    }
  }
  return result;
}
