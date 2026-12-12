import { describe, expect, it } from "vitest";
import { buildLocalPost, collectImageUrls, toSummary } from "../src/transform";
import type { IgMedia } from "../src/types";

const base: IgMedia = {
  id: "1",
  caption: "本日のおすすめ☕️\n#tiecoffee",
  media_type: "IMAGE",
  media_url: "https://cdn.example/1.jpg",
  permalink: "https://www.instagram.com/p/ABC/",
  timestamp: "2026-12-01T00:00:00+0000",
};

describe("buildLocalPost", () => {
  it("最新情報・説明文・画像・ボタン「詳細」に投稿URLを設定する", () => {
    expect(buildLocalPost(base)).toEqual({
      languageCode: "ja",
      summary: "本日のおすすめ☕️\n#tiecoffee",
      topicType: "STANDARD",
      callToAction: { actionType: "LEARN_MORE", url: "https://www.instagram.com/p/ABC/" },
      media: [{ mediaFormat: "PHOTO", sourceUrl: "https://cdn.example/1.jpg" }],
    });
  });

  it("カルーセルは全ての画像を含め、動画はサムネイルを使う", () => {
    const m: IgMedia = {
      ...base,
      media_type: "CAROUSEL_ALBUM",
      media_url: "https://cdn.example/a.jpg",
      children: {
        data: [
          { id: "a", media_type: "IMAGE", media_url: "https://cdn.example/a.jpg" },
          { id: "b", media_type: "VIDEO", media_url: "https://cdn.example/b.mp4", thumbnail_url: "https://cdn.example/b.jpg" },
          { id: "c", media_type: "IMAGE", media_url: "https://cdn.example/c.jpg" },
        ],
      },
    };
    expect(collectImageUrls(m)).toEqual(["https://cdn.example/a.jpg", "https://cdn.example/b.jpg", "https://cdn.example/c.jpg"]);
  });

  it("キャプションなしでも投稿できる", () => {
    expect(buildLocalPost({ ...base, caption: undefined }).summary).toBe("");
  });
});

describe("toSummary", () => {
  it("1,500文字を超えたら切り詰める（絵文字を壊さない）", () => {
    const s = toSummary("☕️".repeat(2000));
    expect(Array.from(s).length).toBeLessThanOrEqual(1500);
    expect(s.endsWith("…")).toBe(true);
  });
});
