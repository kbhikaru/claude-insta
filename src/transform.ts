import type { IgChild, IgMedia, LocalPost } from "./types";

/** Googleビジネスプロフィール投稿の説明文の上限（画面の 0/1,500） */
export const SUMMARY_MAX = 1500;

/**
 * 説明文を1,500文字以内に収める。
 * 絵文字などのサロゲートペアを途中で切らないよう、コードポイント単位で数える。
 */
export function toSummary(caption: string | undefined, max = SUMMARY_MAX): string {
  const text = (caption ?? "").replace(/\r\n/g, "\n").trim();
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  return chars.slice(0, max - 1).join("").trimEnd() + "…";
}

function imageUrlOf(m: Pick<IgChild, "media_type" | "media_url" | "thumbnail_url">): string | undefined {
  // 動画はGoogleの投稿APIへ直接渡せないため、サムネイル画像を使う
  return m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url;
}

/** 投稿に含まれる画像を全て（カルーセルは全枚数）取り出す */
export function collectImageUrls(media: IgMedia): string[] {
  const items: Pick<IgChild, "media_type" | "media_url" | "thumbnail_url">[] =
    media.media_type === "CAROUSEL_ALBUM" && media.children?.data?.length
      ? media.children.data
      : [media];
  const urls = items.map(imageUrlOf).filter((u): u is string => !!u);
  return [...new Set(urls)];
}

/** Instagramの投稿 → Googleビジネスプロフィールの「最新情報」投稿 */
export function buildLocalPost(media: IgMedia, ctaAction = "LEARN_MORE"): LocalPost {
  const post: LocalPost = {
    languageCode: "ja",
    summary: toSummary(media.caption),
    topicType: "STANDARD", // 最新情報
    callToAction: { actionType: ctaAction, url: media.permalink }, // ボタン「詳細」→ 投稿のURL
  };
  const images = collectImageUrls(media);
  if (images.length) {
    post.media = images.map((sourceUrl) => ({ mediaFormat: "PHOTO" as const, sourceUrl }));
  }
  return post;
}

/** 転載の対象にするか（ストーリーズは除外） */
export function isEligible(media: IgMedia): boolean {
  return media.media_product_type !== "STORY";
}
