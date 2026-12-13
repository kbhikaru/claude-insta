import { createLocalPost, getGoogleAccessToken } from "./gbp";
import { fetchRecentMedia, getIgAuth, tokenKind } from "./instagram";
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

/** まだ登録されていない設定の名前を返す（すべてそろうまで転載は動かさない） */
function missingConfig(env: Env): string[] {
  const required = ["IG_ACCESS_TOKEN", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN", "GBP_ACCOUNT_ID", "GBP_LOCATION_ID"] as const;
  return required.filter((k) => !env[k] || env[k] === "REPLACE_ME");
}

async function run(env: Env) {
  // Instagramの鍵だけ先に登録された場合も、ここで長期トークンへの交換を済ませる
  // （EAAの短期トークンは1〜2時間で切れるため、Google側の準備を待たない）
  let instagram: unknown = null;
  if (env.IG_ACCESS_TOKEN) {
    try {
      const auth = await getIgAuth(env);
      instagram = { ok: true, tokenType: auth.kind, igUserId: auth.igUserId, username: auth.username };
      console.log("Instagram接続OK", JSON.stringify(instagram));
    } catch (e) {
      instagram = { ok: false, error: e instanceof Error ? e.message : String(e) };
      console.error("Instagram接続エラー", JSON.stringify(instagram));
    }
  }

  const missing = missingConfig(env);
  if (missing.length) {
    console.log("未設定の項目があるため転載を待機中:", missing.join(", "));
    return { waitingFor: missing, instagram };
  }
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
    // GET /health … 設定がそろっているかを確認（秘密の値は返さない）
    if (req.method === "GET" && url.pathname === "/health") {
      const missing = missingConfig(env);
      const kind = env.IG_ACCESS_TOKEN ? tokenKind(env.IG_ACCESS_TOKEN.trim()) : null;
      return json({
        ready: missing.length === 0,
        missing,
        adminTokenSet: !!env.ADMIN_TOKEN,
        instagramTokenType: kind === "facebook" ? "EAA（Facebookログイン）" : kind === "instagram" ? "IGAA（Instagramログイン）" : null,
        // EAAトークンは短期（1〜2時間）のことが多いため、自動で期限なしに交換するにはアプリIDとシークレットが必要
        fbAppSecretSet: !!(env.FB_APP_ID && env.FB_APP_SECRET),
      });
    }

    if (!env.ADMIN_TOKEN || req.headers.get("authorization") !== `Bearer ${env.ADMIN_TOKEN}`) {
      return new Response("Not found", { status: 404 });
    }

    // GET /instagram … Instagramにつながるか確認（投稿はしない）
    if (req.method === "GET" && url.pathname === "/instagram") {
      const auth = await getIgAuth(env);
      const media = await fetchRecentMedia(env, 1);
      return json({ ok: true, tokenType: auth.kind, igUserId: auth.igUserId, username: auth.username, latest: media[0]?.permalink ?? null });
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
