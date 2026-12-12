// Googleビジネスプロフィール API 用のリフレッシュトークンを取得する（初回セットアップで1回だけ実行）
// 使い方: GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run google-auth
import http from "node:http";

const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = process.env;
if (!clientId || !clientSecret) {
  console.error("GOOGLE_CLIENT_ID と GOOGLE_CLIENT_SECRET を環境変数で指定してください");
  process.exit(1);
}
const port = 8765;
const redirectUri = `http://localhost:${port}/callback`;
const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
authUrl.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: "code",
  scope: "https://www.googleapis.com/auth/business.manage",
  access_type: "offline",
  prompt: "consent",
}).toString();

console.log("\nGoogleビジネスプロフィールを管理しているGoogleアカウントで、次のURLを開いてください:\n");
console.log(authUrl.toString(), "\n");

http
  .createServer(async (req, res) => {
    const code = new URL(req.url, redirectUri).searchParams.get("code");
    if (!code) return res.end("code がありません");
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
    });
    const data = await r.json();
    res.end("完了しました。ターミナルに戻ってください。");
    if (!data.refresh_token) {
      console.error("リフレッシュトークンを取得できませんでした:", data);
      process.exit(1);
    }
    console.log("GOOGLE_REFRESH_TOKEN =", data.refresh_token);
    console.log("\n次のコマンドで登録してください: npx wrangler secret put GOOGLE_REFRESH_TOKEN");
    process.exit(0);
  })
  .listen(port);
