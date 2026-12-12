import { createLocalPost, getGoogleAccessToken } from "./gbp";
import { fetchRecentMedia } from "./instagram";
import { syncOnce } from "./sync";
import { buildLocalPost } from "./transform";
import type { Env, LocalPost } from "./types";

function makePublisher(env: Env) {
  let token: string | undefined;
  return async (post: LocalPost) => {
    token ??= await getGoogleAccessToken(env);
    const created = await createLocalPost(env, token, post);
    return created.name;
  };
}

async function run(env: Env) {
  const result = await syncOnce({
    kv: env.STATE,
    fetchMedia: () => fetchRecentMedia(env),
    publish: makePublisher(env),
    ctaAction: env.GBP_CTA_ACTION || "LEARN_MORE",
    dryRun: env.DRY_RUN === "true",
  });
  console.log(JSON.stringify(result));
  if (result.failed.length) console.error("転載に失敗した投稿があります", JSON.stringify(result.failed));
  return result;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), { status, headers: { "content-type": "application/json; charset=utf-8" } });

export default {
  // 定期実行（wrangler.jsonc の triggers.crons）
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(run(env));
  },

  // 管理用エンドポイント（Authorization: Bearer <ADMIN_TOKEN> が必要）
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!env.ADMIN_TOKEN || req.headers.get("authorization") !== `Bearer ${env.ADMIN_TOKEN}`) {
      return new Response("Not found", { status: 404 });
    }

    // GET /preview … 最新投稿がどんな内容でGoogleに投稿されるか確認（投稿はしない）
    if (req.method === "GET" && url.pathname === "/preview") {
      const media = await fetchRecentMedia(env, 3);
      return json(media.map((m) => ({ permalink: m.permalink, post: buildLocalPost(m, env.GBP_CTA_ACTION) })));
    }

    // POST /run … 定期実行を今すぐ1回動かす
    if (req.method === "POST" && url.pathname === "/run") {
      return json(await run(env));
    }

    // POST /post?id=<Instagram投稿ID> … 指定した投稿を手動で転載（動作確認・取りこぼし対応）
    if (req.method === "POST" && url.pathname === "/post") {
      const id = url.searchParams.get("id");
      const m = (await fetchRecentMedia(env, 50)).find((x) => x.id === id);
      if (!m) return json({ error: "投稿が見つかりません（直近50件から検索）" }, 404);
      const name = await makePublisher(env)(buildLocalPost(m, env.GBP_CTA_ACTION));
      await env.STATE.put(`done:${m.id}`, JSON.stringify({ gbpPost: name, permalink: m.permalink, at: new Date().toISOString() }));
      return json({ posted: name });
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
