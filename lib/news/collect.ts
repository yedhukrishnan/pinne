import { extractArticle } from "../extraction/article.ts";
import { parseFeed, type FeedItem } from "./feed.ts";
import { isUnwanted, MAGAZINE, RULES, SECTIONS, SITE } from "./mathrubhumi.ts";
import { groupStories } from "./stories.ts";

export type NewsArticle = {
  title: string;
  author: string | null;
  url: string;
  publishedAt: string;
  bodyXhtml: string;
  /** The topic, for articles in the magazine section. */
  topic?: string;
  /** Other articles about the same story, which are not in the issue. */
  related?: { title: string; url: string }[];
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

async function readArticle(item: FeedItem, fetchText: typeof fetchPage): Promise<NewsArticle | null> {
  const found = extractArticle(await fetchText(item.url), item.url, RULES);
  if (!found || found.length < MIN_LENGTH) return null;
  return {
    title: item.title,
    author: found.author,
    url: item.url,
    publishedAt: item.publishedAt.toISOString(),
    bodyXhtml: found.bodyXhtml,
  };
}

/** Reads the first article of a story that works, and lists the others as related. */
async function readStory(story: FeedItem[], fetchText: typeof fetchPage): Promise<NewsArticle | null> {
  for (const item of story) {
    const article = await readArticle(item, fetchText).catch(() => null);
    if (!article) continue;
    const related = story.filter((other) => other !== item).map(({ title, url }) => ({ title, url }));
    return related.length ? { ...article, related } : article;
  }
  return null;
}

/** Reads stories in order until there are enough. Those without a usable page are skipped. */
async function readStories(stories: FeedItem[][], limit: number, fetchText: typeof fetchPage): Promise<NewsArticle[]> {
  const articles: NewsArticle[] = [];
  const waiting = [...stories];
  while (waiting.length && articles.length < limit) {
    const batch = waiting.splice(0, Math.min(PARALLEL, limit - articles.length));
    const results = await Promise.all(batch.map((story) => readStory(story, fetchText)));
    articles.push(...results.filter((article) => article !== null));
  }
  return articles;
}

type Options = {
  /** News published after this time comes first. */
  since: Date;
  /** Older news, back to this time, fills the places that are left. */
  fillSince: Date;
  /** Take magazine articles published after this time. */
  magazineSince: Date;
  /** Addresses to leave out, because an earlier issue had them. */
  skip?: Set<string>;
  fetchText?: typeof fetchPage;
};

/**
 * Collects one article for each story. In the news sections, fresh stories
 * come first, and then those with the most articles, because the site writes most about what matters most.
 */
export async function collectNews(options: Options): Promise<NewsSection[]> {
  const { since, fillSince, magazineSince, skip, fetchText = fetchPage } = options;
  const seen = new Set(skip);
  // A feed that fails counts as empty, so the others still make an issue.
  const readFeed = async (feed: string) => parseFeed(await fetchText(feed));
  const newItems = async (feeds: string[], after: Date): Promise<FeedItem[][]> => {
    const results: PromiseSettledResult<FeedItem[]>[] = [];
    for (let start = 0; start < feeds.length; start += PARALLEL) {
      results.push(...(await Promise.allSettled(feeds.slice(start, start + PARALLEL).map(readFeed))));
    }
    return results.map((result) =>
      (result.status === "fulfilled" ? result.value : [])
        .filter(({ url, publishedAt }) => publishedAt > after && !isUnwanted(url) && !seen.has(url) && seen.add(url))
        .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()),
    );
  };

  const sections: NewsSection[] = [];

  // Stories are found across all sections, and go where most of their articles are.
  const news = await newItems(SECTIONS.map(({ feed }) => feed), fillSince);
  const isFresh = (story: FeedItem[]) => story.some(({ publishedAt }) => publishedAt > since);
  const stories = groupStories(news.flat()).sort(
    (a, b) =>
      Number(isFresh(b)) - Number(isFresh(a)) ||
      b.length - a.length ||
      b[0].publishedAt.getTime() - a[0].publishedAt.getTime(),
  );
  const homeOf = (story: FeedItem[]) => {
    const counts = news.map((items) => story.filter((item) => items.includes(item)).length);
    return counts.indexOf(Math.max(...counts));
  };
  for (const [index, { name, limit }] of SECTIONS.entries()) {
    const articles = await readStories(stories.filter((story) => homeOf(story) === index), limit, fetchText);
    if (articles.length) sections.push({ name, articles });
  }

  // Magazine articles only seem related, so their groups are used to avoid repeats and not shown.
  const magazine: NewsArticle[] = [];
  const topics = await newItems(MAGAZINE.topics.map(({ feed }) => feed), magazineSince);
  for (const [index, { name: topic }] of MAGAZINE.topics.entries()) {
    const newest = groupStories(topics[index]).sort((a, b) => b[0].publishedAt.getTime() - a[0].publishedAt.getTime());
    for (const { related: _, ...article } of await readStories(newest, MAGAZINE.limit, fetchText)) {
      magazine.push({ ...article, topic });
    }
  }
  if (magazine.length) sections.push({ name: MAGAZINE.name, articles: magazine });
  return sections;
}
