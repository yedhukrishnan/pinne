import { extractArticle } from "../extraction/article.ts";
import { parseFeed, type FeedItem } from "./feed.ts";
import { RULES, SECTIONS, SITE } from "./mathrubhumi.ts";

export type NewsArticle = {
  title: string;
  author: string | null;
  url: string;
  publishedAt: string;
  bodyXhtml: string;
};
export type NewsSection = { name: string; articles: NewsArticle[] };

const MIN_LENGTH = 200; // shorter pages are videos, galleries or subscriber previews
const MAX_BYTES = 5_000_000;
const PARALLEL = 4; // go easy on the site

/** Fetches a page from the news site only, without following redirects elsewhere. */
export async function fetchPage(address: string): Promise<string> {
  if (new URL(address).origin !== SITE) throw new Error("Not a page on the news site");
  const response = await fetch(address, {
    redirect: "error",
    headers: { "User-Agent": "Mozilla/5.0 (compatible; personal-news-reader)" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error("Page too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Reads candidates in order until the section is full. Pages that fail are skipped. */
async function readArticles(items: FeedItem[], limit: number, fetchText: typeof fetchPage): Promise<NewsArticle[]> {
  const articles: NewsArticle[] = [];
  const waiting = [...items];
  while (waiting.length && articles.length < limit) {
    const batch = waiting.splice(0, Math.min(PARALLEL, limit - articles.length));
    const results = await Promise.allSettled(
      batch.map(async (item) => {
        const found = extractArticle(await fetchText(item.url), item.url, RULES);
        if (!found || found.length < MIN_LENGTH) return null;
        return {
          title: item.title,
          author: found.author,
          url: item.url,
          publishedAt: item.publishedAt.toISOString(),
          bodyXhtml: found.bodyXhtml,
        };
      }),
    );
    for (const result of results) {
      if (result.status === "fulfilled" && result.value) articles.push(result.value);
    }
  }
  return articles;
}

/** Collects articles published after `since`, newest first, each in one section only. */
export async function collectNews(since: Date, fetchText = fetchPage): Promise<NewsSection[]> {
  const feeds = await Promise.allSettled(SECTIONS.map(async ({ feed }) => parseFeed(await fetchText(feed))));
  const seen = new Set<string>();
  const sections: NewsSection[] = [];
  for (const [index, { name, limit }] of SECTIONS.entries()) {
    const feed = feeds[index];
    if (feed.status === "rejected") continue; // the other sections still make an issue
    const items = feed.value
      .filter((item) => item.publishedAt > since && !seen.has(item.url) && seen.add(item.url))
      .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
    const articles = await readArticles(items, limit, fetchText);
    if (articles.length) sections.push({ name, articles });
  }
  return sections;
}
