import { JSDOM } from "jsdom";

export type FeedItem = { title: string; url: string; publishedAt: Date };

/** Reads an RSS feed, and skips items without a title, address or date. */
export function parseFeed(xml: string): FeedItem[] {
  const { document } = new JSDOM(xml, { contentType: "text/xml" }).window;
  return [...document.querySelectorAll("item")].flatMap((item) => {
    const text = (tag: string) => item.getElementsByTagName(tag)[0]?.textContent?.trim() ?? "";
    const publishedAt = new Date(text("pubDate"));
    const url = text("link");
    const title = text("title");
    if (!title || !URL.canParse(url) || Number.isNaN(publishedAt.getTime())) return [];
    return [{ title, url, publishedAt }];
  });
}
