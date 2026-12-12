export interface Env {
  STATE: KVNamespace;
  // secrets
  IG_ACCESS_TOKEN: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_REFRESH_TOKEN: string;
  ADMIN_TOKEN?: string;
  // vars
  GBP_ACCOUNT_ID: string;
  GBP_LOCATION_ID: string;
  GBP_CTA_ACTION?: string;
  DRY_RUN?: string;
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
