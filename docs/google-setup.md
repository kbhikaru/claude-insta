# Google側の設定手順（詳しい版）

Googleマップ（Googleビジネスプロフィール）へ投稿するための設定です。
**ブラウザだけで完結**します（ターミナルやコマンドは不要）。所要時間の目安：30〜40分。

> ※ Google Cloudの画面は表記が変わることがあります。ボタン名が少し違う場合は近いものを選んでください。
> ※ 作業はすべて、**Googleビジネスプロフィール（TIE COFFEE）を管理しているGoogleアカウント**で行ってください。

最終的にCloudflareへ登録するのは次の5つです。

| 変数名 | タイプ | 取得するSTEP |
|---|---|---|
| `GOOGLE_CLIENT_ID` | シークレット | STEP 3 |
| `GOOGLE_CLIENT_SECRET` | シークレット | STEP 3 |
| `GOOGLE_REFRESH_TOKEN` | シークレット | STEP 4 |
| `GBP_ACCOUNT_ID` | テキスト（今は `REPLACE_ME`） | STEP 5 |
| `GBP_LOCATION_ID` | テキスト（今は `REPLACE_ME`） | STEP 5 |
| `ADMIN_TOKEN` | シークレット | STEP 6 |

---

## STEP 0. API利用申請の承認を待つ（申請済み）

- 承認されると、申請時のメールアドレスに通知が届きます。
- 承認前でも **STEP 1〜3 は進められます**。STEP 4以降は承認後に行ってください
  （承認前はAPIの利用枠が「0」のため、STEP 5で `429` や `403` エラーになります）。
- 承認の確認方法：Google Cloud →「APIとサービス」→「My Business Account Management API」→「割り当て」で、
  1分あたりのリクエスト数が **0 ではなく 300** などになっていれば承認済みです。

---

## STEP 1. APIを有効にする

1. https://console.cloud.google.com/ を開き、上部のプロジェクト選択で **申請したプロジェクト** を選ぶ
2. 左メニュー「**APIとサービス**」→「**ライブラリ**」
3. 次の3つをそれぞれ検索して「**有効にする**」
   - **Google My Business API**（投稿に使う）
   - **My Business Account Management API**（アカウントIDの確認に使う）
   - **My Business Business Information API**（店舗IDの確認に使う）

---

## STEP 2. OAuth同意画面を設定する

1. 左メニュー「**APIとサービス**」→「**OAuth同意画面**」
   （「Google Auth Platform」という画面が開く場合もあります）
2. 未設定なら「**開始**」/「作成」
   - アプリ名：例）`TIE COFFEE 投稿連携`
   - ユーザーサポートメール：自分のメール
   - 対象（User type）：**外部（External）**
   - 連絡先メール：自分のメール → 同意して作成
3. **公開ステータスを「本番環境（In production）」にする**　← 重要
   - 「対象（Audience）」または同意画面のトップにある「**アプリを公開**」→「確認」
   - 「テスト」のままだと、**STEP 4のトークンが7日で切れて**連携が止まります
   - Googleの審査は不要です（自分のアカウントだけで使うため）。後で「確認されていないアプリ」と警告が出ますが問題ありません

---

## STEP 3. OAuthクライアントを作る

1. 左メニュー「**APIとサービス**」→「**認証情報**」→「**＋認証情報を作成**」→「**OAuthクライアントID**」
   （Google Auth Platformの場合は「クライアント」→「クライアントを作成」）
2. アプリケーションの種類：**ウェブアプリケーション**
3. 名前：例）`insta-to-gbp`
4. 「**承認済みのリダイレクトURI**」に次を追加（1文字も違わないように）：
   ```
   https://developers.google.com/oauthplayground
   ```
5. 「作成」→ 表示された2つを控える
   - **クライアントID** → `GOOGLE_CLIENT_ID`
   - **クライアントシークレット** → `GOOGLE_CLIENT_SECRET`（パスワード扱い）

---

## STEP 4. リフレッシュトークンを取得する（承認後）

Googleの公式ツール「OAuth 2.0 Playground」を使います。

1. https://developers.google.com/oauthplayground を開く
2. 右上の **⚙（歯車）** をクリック
   - 「**Use your own OAuth credentials**」にチェック
   - OAuth Client ID / OAuth Client secret に STEP 3 の値を貼り付け → 「Close」
3. 左の「**Step 1 Select & authorize APIs**」の一番下の入力欄に次を貼り付け：
   ```
   https://www.googleapis.com/auth/business.manage
   ```
   →「**Authorize APIs**」
4. Googleのログイン画面 → **ビジネスプロフィールを管理しているアカウント**を選ぶ
   - 「Googleはこのアプリを確認していません」と出たら「**詳細**」→「**（アプリ名）に移動（安全ではないページ）**」
   - 権限を「**許可**」
5. 「**Step 2 Exchange authorization code for tokens**」→「**Exchange authorization code for tokens**」
6. 表示された **Refresh token**（`1//` で始まる文字列）をコピー → `GOOGLE_REFRESH_TOKEN`

> ⚙の「Auto-refresh the token before it expires」は触らなくてOKです。

---

## STEP 5. アカウントIDと店舗IDを調べる（承認後）

STEP 4 の画面のまま続けます。

### 5-1. アカウントID
1. 「**Step 3 Configure request to API**」を開く
2. HTTP Method：**GET**、Request URI に次を貼り付け →「**Send the request**」
   ```
   https://mybusinessaccountmanagement.googleapis.com/v1/accounts
   ```
3. 右側の結果に次のような行があります：
   ```json
   "name": "accounts/123456789012345678901",
   "accountName": "TIE COFFEE",
   ```
   `accounts/` の後ろの数字 → **`GBP_ACCOUNT_ID`**
   （複数ある場合は、店舗を管理しているもの。個人名のアカウントの場合もあります）

### 5-2. 店舗ID
1. Request URI を次に変えて送信（`ここにアカウントID` を置き換え）：
   ```
   https://mybusinessbusinessinformation.googleapis.com/v1/accounts/ここにアカウントID/locations?readMask=name,title
   ```
2. 結果の例：
   ```json
   "name": "locations/9876543210987654321",
   "title": "TIE COFFEE",
   ```
   `locations/` の後ろの数字 → **`GBP_LOCATION_ID`**

> `locations` が空なら、5-1 で別のアカウントIDを試してください。

---

## STEP 6. 管理用パスワードを決める

`ADMIN_TOKEN` は、動作確認用のページを開くための合言葉です。自分で決めた**長くて推測されにくい文字列**（30文字以上、英数字）にしてください。
パスワード管理アプリの「パスワード生成」機能を使うと簡単です。

---

## STEP 7. Cloudflareに登録する

1. https://dash.cloudflare.com/ →「**Workers & Pages**」→「**insta-to-gbp**」→「**設定**」→「**変数とシークレット**」
2. 「追加」で、タイプ「**シークレット**」として4つ登録：
   `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REFRESH_TOKEN` / `ADMIN_TOKEN`
3. 既にある「テキスト」の `GBP_ACCOUNT_ID` / `GBP_LOCATION_ID` の値を、STEP 5 の数字に**書き換え**
4. 「**デプロイ**」

確認：https://insta-to-gbp.kb-hikaru.workers.dev/health で `"ready": true` になっていれば登録完了です。

---

## 登録後の動き

- 登録後最初の実行（15分以内）では、**今あるInstagramの投稿を「転載済み」として記録するだけ**です（Googleには投稿しません）。
- 以降、Instagramに新しい投稿があると、**15分以内にGoogleマップの「最新情報」へ自動転載**されます。

## よくあるつまずき

| 症状 | 対処 |
|---|---|
| STEP 4で `redirect_uri_mismatch` | STEP 3のリダイレクトURIが `https://developers.google.com/oauthplayground` と完全一致しているか（末尾の `/` なし） |
| STEP 4でRefresh tokenが出ない | ⚙で「Use your own OAuth credentials」にチェックしてから、Step 1をやり直す |
| STEP 5で `429` / `403` / `PERMISSION_DENIED` | API申請が未承認、またはSTEP 1のAPIが有効になっていない |
| 1週間ほどで転載が止まった | STEP 2の公開ステータスが「テスト」のまま。「本番環境」にしてSTEP 4からやり直し |
