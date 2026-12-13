# Instagram APIのアクセストークン取得手順（詳しい版）

> **EAA で始まるトークンしか出てこない場合** → 下の「[EAAトークンで進める場合](#eaaトークンで進める場合)」へ。
> このシステムは **IGAA… / EAA… どちらのトークンでも動きます**。転載の内容（最新情報・説明・画像・「詳細」ボタン）は同じです。

このシステムに必要なのは **`IG_ACCESS_TOKEN`（Instagramの長期アクセストークン）1つだけ** です。
所要時間の目安：30分ほど。パソコンのブラウザで進めるのがおすすめです。

> ※ Metaの管理画面は頻繁に表記が変わります。ボタン名が少し違う場合は、近い名前のものを選んでください。
> ※ 英語表示の場合の名前も（ ）で併記しています。

---

## STEP 0. Instagramを「プロアカウント」にする

すでにビジネスアカウントなら飛ばしてOKです。

1. Instagramアプリで @tiecoffee.kikkake にログイン
2. プロフィール → 右上の「≡」→「アカウントの種類とツール」
3. 「プロアカウントに切り替える」→ カテゴリ（例：カフェ）を選ぶ →「ビジネス」を選択

**Facebookページとの連携は不要**です（この方式はInstagramのログインだけで使えます）。

---

## STEP 1. Meta for Developers に開発者登録する

1. https://developers.facebook.com/ を開く
2. 右上「ログイン」→ **Facebookアカウント**でログイン（個人アカウントでOK。投稿には影響しません）
3. 初めての場合は「スタートガイド（Get Started）」から開発者登録
   - 利用規約に同意 → 電話番号またはメールの認証 → 職業は「開発者」などでOK

---

## STEP 2. アプリを作る

1. 右上「マイアプリ（My Apps）」→「アプリを作成（Create App）」
2. **アプリの詳細**
   - アプリ名：例）`tiecoffee-gbp-sync`（自由。お客様には表示されません）
   - アプリの連絡先メールアドレス：自分のメール
3. **ユースケース**：
   「**Instagramでメッセージとコンテンツを管理（Manage messaging & content on Instagram）**」を選ぶ
4. **ビジネス**：「まだビジネスポートフォリオをリンクしない」でOK
5. 確認画面 →「アプリを作成（Create app）」→ Facebookのパスワードを再入力

> 画面が違って「アプリタイプ」を聞かれた場合：「**ビジネス**」を選び、作成後のダッシュボードで「Instagram」を「設定」してください。

---

## STEP 3. Instagramアカウントを「テスター」として追加する

自分のアカウントの投稿を読むだけなので、**アプリ審査（App Review）は不要**です。その代わりに、アカウントをアプリの「テスター」にします。

1. アプリのダッシュボード左メニュー「**アプリの役割（App roles）**」→「**役割（Roles）**」
2. 「メンバーを追加（Add People）」→「**Instagramテスター（Instagram Tester）**」
3. `tiecoffee.kikkake` を入力して追加
4. **招待を承認する**（ここを忘れがち）
   - パソコンで https://www.instagram.com/accounts/manage_access/ を開く（@tiecoffee.kikkake でログイン）
   - 「**テスターへの招待（Tester Invites）**」タブ →「承認」

> STEP 4で問題なくトークンが作れた場合は、この手順が不要なこともあります。エラーが出たらここを確認してください。

---

## STEP 4. アクセストークンを発行する

1. 左メニュー「**ユースケース（Use cases）**」
2. 「Instagramでメッセージとコンテンツを管理」の「**カスタマイズ（Customize）**」
3. 「**Instagramログインによる API設定（API setup with Instagram login）**」を開く
4. 「**1. アクセストークンを生成する（Generate access tokens）**」の「**アカウントを追加（Add account）**」
5. Instagramのログイン画面が出るので、**@tiecoffee.kikkake** でログイン → 権限を「許可」
6. 一覧に出たアカウントの横の「**トークンを生成（Generate token）**」をクリック
7. 表示された長い文字列（`IGAA` で始まることが多い）を**コピー**
   - これが **長期アクセストークン（有効期限60日）** です
   - **チャットやメールに貼らないでください**（パスワードと同じ扱いです）

> 権限（Permissions）の欄に `instagram_business_basic` があればOK。メッセージやコメント用の権限は不要です。

---

## STEP 5. トークンが使えるか確認する

ブラウザのアドレス欄に次を貼り付けて開きます（`ここにトークン` を置き換え）：

```
https://graph.instagram.com/me?fields=id,username&access_token=ここにトークン
```

次のように表示されれば成功です：

```json
{ "id": "1784xxxxxxxxxxxx", "username": "tiecoffee.kikkake" }
```

投稿が読めるかも確認できます：

```
https://graph.instagram.com/me/media?fields=id,caption,permalink&access_token=ここにトークン
```

確認が終わったら、ブラウザの履歴からこのURLを消しておくと安心です。

---

## STEP 6. Cloudflareに登録する

1. https://dash.cloudflare.com/ → 左メニュー「**Workers & Pages**」→「**insta-to-gbp**」
2. 「**設定（Settings）**」→「**変数とシークレット（Variables and Secrets）**」→「**追加（Add）**」
3. 入力
   - タイプ：**シークレット（Secret）**
   - 変数名：`IG_ACCESS_TOKEN`
   - 値：STEP 4でコピーしたトークン
4. 「**デプロイ（Deploy）**」

確認：https://insta-to-gbp.kb-hikaru.workers.dev/health を開き、`missing` から `IG_ACCESS_TOKEN` が消えていれば登録完了です。

---

## よくあるつまずき

| 症状 | 対処 |
|---|---|
| ユースケースに「Instagram」が出てこない | 「その他」→ アプリタイプ「ビジネス」で作成し、ダッシュボードで「Instagram」を追加 |
| 「Insufficient developer role」などのエラー | STEP 3のテスター招待を**承認**できているか確認 |
| 「アカウントを追加」でログインできない | Instagramがプロアカウントになっているか確認（STEP 0） |
| STEP 5で `Invalid OAuth access token` | コピー漏れ（前後の空白など）。もう一度「トークンを生成」 |
| アプリを「ライブ（公開）」にする必要は？ | **不要**です。開発モードのままで自分のアカウントは読めます |

## トークンの有効期限について

- トークンは60日で切れますが、**このシステムが週1回自動で延長**するので、基本的に再発行は不要です。
- 長期間止まっていた等で切れてしまった場合は、STEP 4〜6をやり直してください。

---

# EAAトークンで進める場合

`EAA` で始まるのは「**Facebookログイン方式**」のトークンです。Instagramの投稿を **Facebookページ経由** で読みます。

## 必要な条件

- @tiecoffee.kikkake が **プロアカウント（ビジネス）**
- @tiecoffee.kikkake が **Facebookページとリンク**している
  - Facebookページ → 設定 →「リンク済みのアカウント」→ Instagram が接続済みならOK
  - またはInstagramアプリ → プロフィール →「プロフィールを編集」→「ページ」に表示されていればOK
- トークンを作ったFacebookアカウントが、そのFacebookページの管理者

## 手順

### 1. トークンに必要な権限を付ける
グラフAPIエクスプローラ（https://developers.facebook.com/tools/explorer/ ）で：

1. 右側「Metaアプリ」で自分のアプリを選ぶ
2. 「ユーザーまたはページ」は「**ユーザートークン**」
3. 「アクセス許可を追加」で次の3つにチェック
   - `instagram_basic`
   - `pages_show_list`
   - `pages_read_engagement`
   - （ページがビジネスポートフォリオで管理されている場合は `business_management` も）
4. 「**Generate Access Token**」→ Facebookのログイン画面で **TIE COFFEE のページとInstagramを選んで** 許可
5. 表示された `EAA…` をコピー

### 2. アプリIDとアプリシークレットを控える
EAAトークンは **1〜2時間で切れる短期トークン** のことが多いです。
システムが自動で「**期限なしのページトークン**」に交換するため、次の2つも登録します。

- アプリのダッシュボード左メニュー「**アプリの設定（App settings）**」→「**ベーシック（Basic）**」
  - 「**アプリID**」→ `FB_APP_ID`
  - 「**app secret**」の「表示」→ `FB_APP_SECRET`（パスワード扱い）

### 3. Cloudflareに登録する
「Workers & Pages → insta-to-gbp → 設定 → 変数とシークレット → 追加」で、すべて **シークレット** として：

| 変数名 | 値 |
|---|---|
| `IG_ACCESS_TOKEN` | 手順1の `EAA…` |
| `FB_APP_ID` | アプリID |
| `FB_APP_SECRET` | app secret |

→「デプロイ」

> **短期トークンが切れる前（取得から1時間以内）に登録してください。**
> 登録後の最初の実行（15分以内）で期限なしのトークンに交換され、以後は再発行不要です。
> 間に合わなかった場合は、手順1でトークンを作り直して `IG_ACCESS_TOKEN` を更新すればOKです。

### 4. 確認する
https://insta-to-gbp.kb-hikaru.workers.dev/health を開いて、次のようになっていればOK：

```json
"instagramTokenType": "EAA（Facebookログイン）",
"fbAppSecretSet": true
```

## システムユーザーのトークン（ビジネス設定で発行）の場合

Metaビジネス設定の「システムユーザー」で発行した `EAA…` は **期限なし** で便利ですが、
Facebookページ経由でInstagramアカウントを自動で探せないことがあります。
その場合は **InstagramアカウントIDを直接登録** します。

1. https://business.facebook.com/settings/ →「アカウント」→「**Instagramアカウント**」
2. @tiecoffee.kikkake を選ぶ → 表示される **ID（数字）** をコピー
   - 同じ画面の「アクセス許可を割り当て」で、トークンを発行したシステムユーザーに割り当てられているかも確認
3. Cloudflareの「変数とシークレット」に追加（タイプ：**テキスト**）
   - 変数名：`IG_USER_ID`
   - 値：コピーしたID

## EAAでのつまずき

| 症状 | 対処 |
|---|---|
| 「Instagramアカウントが見つかりません」 | InstagramとFacebookページのリンク、手順1の権限（特に `instagram_basic` `pages_show_list`）、ログイン時にページを選んだかを確認 |
| ページが複数あって別のページが選ばれる | 「テキスト」変数 `IG_USERNAME` に `tiecoffee.kikkake` を追加 |
| `Session has expired` | 短期トークンが切れています。作り直して `IG_ACCESS_TOKEN` を更新 |
