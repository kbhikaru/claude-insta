# claude-insta

Instagram（[@tiecoffee.kikkake](https://www.instagram.com/tiecoffee.kikkake/)）に新しい投稿が上がると、
Googleマップ（Googleビジネスプロフィール）の **「最新情報」** に自動で同じ内容を投稿する仕組みです。

## 投稿される内容

| Googleの投稿画面 | 入る内容 |
|---|---|
| 種類 | **最新情報** |
| 説明 | Instagramの投稿文（1,500文字を超える場合は末尾を「…」で省略） |
| 画像 | 投稿の画像を**全て**（複数枚投稿は全枚数。動画・リールはサムネイル画像） |
| ボタンの追加 | **詳細** |
| ボタンのリンク | **Instagram投稿のURL**（例: `https://www.instagram.com/p/xxxx/`） |

- 15分ごとにInstagramを確認します（`wrangler.jsonc` の `crons` で変更可）。
- **初回の実行では過去の投稿は転載せず**、それ以降の新着だけを転載します。
- 同じ投稿を二重に転載することはありません。失敗した場合は次の回に再試行します（最大5回）。
- ストーリーズは対象外です。

## 仕組み

```
Instagram Graph API ──(15分ごと)──> Cloudflare Worker ──> Google Business Profile API
                                         │                  （localPosts.create）
                                         └─ Cloudflare KV（転載済みの記録・トークン）
```

## セットアップ

### 1. Instagram側
1. Instagramアカウントを **プロアカウント（ビジネス）** にする。
2. [Meta for Developers](https://developers.facebook.com/) でアプリを作り、「Instagram API（Instagramログイン）」を追加。
3. `instagram_business_basic` 権限で **長期アクセストークン** を発行する。
   - トークンは60日で失効しますが、この仕組みが週1回自動で更新します。

### 2. Google側
1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作成。
2. **Business Profile APIの利用申請**を行う（[申請フォーム](https://developers.google.com/my-business/content/prereqs)。承認まで数日かかることがあります）。
3. 承認後、次のAPIを有効化:
   - Google My Business API（投稿用 v4）
   - My Business Account Management API
   - My Business Business Information API
4. 「OAuth クライアントID」を作成（種類: デスクトップアプリ）。
5. リフレッシュトークンを取得（店舗を管理しているGoogleアカウントでログイン）:
   ```bash
   GOOGLE_CLIENT_ID=xxx GOOGLE_CLIENT_SECRET=yyy npm run google-auth
   ```
6. アカウントIDとロケーションIDを確認:
   ```bash
   GOOGLE_CLIENT_ID=xxx GOOGLE_CLIENT_SECRET=yyy GOOGLE_REFRESH_TOKEN=zzz npm run google-locations
   ```
   表示された値を `wrangler.jsonc` の `GBP_ACCOUNT_ID` / `GBP_LOCATION_ID` に書く。

### 3. Cloudflareにデプロイ
```bash
npm install
npx wrangler kv namespace create STATE   # 表示されたIDを wrangler.jsonc に書く
npx wrangler secret put IG_ACCESS_TOKEN
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put GOOGLE_REFRESH_TOKEN
npx wrangler secret put ADMIN_TOKEN       # 管理用のパスワード（任意の長い文字列）
npm run deploy
```

### 4. 動作確認
```bash
# どんな内容で投稿されるかを確認（実際には投稿しない）
curl -H "Authorization: Bearer <ADMIN_TOKEN>" https://insta-to-gbp.<subdomain>.workers.dev/preview

# 初回の実行（過去の投稿を「転載済み」として記録）
curl -X POST -H "Authorization: Bearer <ADMIN_TOKEN>" https://insta-to-gbp.<subdomain>.workers.dev/run

# 既存の投稿を1件だけ試しに転載したいとき（IDは /preview の permalink から確認）
curl -X POST -H "Authorization: Bearer <ADMIN_TOKEN>" "https://insta-to-gbp.<subdomain>.workers.dev/post?id=<Instagram投稿ID>"
```
`wrangler.jsonc` の `DRY_RUN` を `"true"` にすると、Googleへは投稿せずログだけ出ます。

## 開発
```bash
npm test          # テスト
npm run typecheck # 型チェック
```

## 注意点
- Googleは投稿内容を審査します。**電話番号を含む投稿文**や規約に触れる内容は却下されることがあります。
- 画像はGoogleがInstagramから直接取り込みます。Instagram側で投稿を削除しても、Google側の投稿は残ります。
