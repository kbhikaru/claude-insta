export interface Env {
  STATE: KVNamespace;
  // secrets
  IG_ACCESS_TOKEN: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_REFRESH_TOKEN: string;
  ADMIN_TOKEN?: string;
  /** EAA（Facebookログイン）トークンを使う場合のみ: 短期トークンを無期限のページトークンに交換するために使う */
  FB_APP_ID?: string;
  FB_APP_SECRET?: string;
  // vars
  GBP_ACCOUNT_ID: string;
  GBP_LOCATION_ID: string;
  GBP_CTA_ACTION?: string;
  DRY_RUN?: string;
  /** EAAトークンで使うInstagramアカウントID（ビジネス設定 → Instagramアカウントで確認）。指定すればページ経由の自動検出をしない */
  IG_USER_ID?: string;
  /** EAAトークンで、Facebookページが複数ある場合に対象を絞る（例: tiecoffee.kikkake） */
  IG_USERNAME?: string;
  /** Graph APIのバージョン（例: v23.0）。空なら指定なし */
  GRAPH_API_VERSION?: string;
}

export type IgMediaType = "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";

export interface IgChild {
  id: string;
  media_type: IgMediaType;
  media_url?: string;
  thumbnail_url?: string;
}

export interface IgMedia {
  id: string;
  caption?: string;
  media_type: IgMediaType;
  media_product_type?: string; // FEED / REELS / STORY
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
  children?: { data: IgChild[] };
}

export interface LocalPost {
  languageCode: string;
  summary: string;
  topicType: "STANDARD";
  callToAction?: { actionType: string; url: string };
  media?: { mediaFormat: "PHOTO"; sourceUrl: string }[];
}
