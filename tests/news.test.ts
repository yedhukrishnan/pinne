import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ listIssues: vi.fn(), saveIssue: vi.fn() }));
vi.mock("@/lib/db/news", () => db);

import { collectNews, fetchPage } from "@/lib/news/collect";
import { parseFeed } from "@/lib/news/feed";
import { createDailyIssue, indianDate } from "@/lib/news/issue";
import { SECTIONS, SITE } from "@/lib/news/mathrubhumi";

const HOUR = 3_600_000;
const now = new Date("2026-12-28T00:20:00Z");
const item = (path: string, hoursAgo: number) =>
  `<item><title><![CDATA[Title ${path}]]></title><link>${SITE}/${path}</link><pubDate>${new Date(now.getTime() - hoursAgo * HOUR).toUTCString()}</pubDate></item>`;
const feed = (...items: string[]) => `<?xml version="1.0"?><rss><channel>${items.join("")}</channel></rss>`;
const page = (length = 300) => `<html><body><div id="article-body"><p>${"x".repeat(length)}</p></div></body></html>`;
const since = new Date(now.getTime() - 24 * HOUR);

describe("parseFeed", () => {
  it("reads items and skips incomplete ones", () => {
    const items = parseFeed(feed(item("a", 1), "<item><title>No link</title></item>"));
    expect(items).toEqual([{ title: "Title a", url: `${SITE}/a`, publishedAt: new Date(now.getTime() - HOUR) }]);
  });
});

describe("collectNews", () => {
  const [kerala, india] = SECTIONS;

  it("takes recent articles, newest first, without repeats, videos or broken pages", async () => {
    const sections = await collectNews(since, async (url) => {
      if (url === kerala.feed) return feed(item("older", 5), item("newer", 1), item("yesterday", 30), item("video", 2));
      if (url === india.feed) return feed(item("newer", 1), item("broken", 1), item("india", 1));
      if (url.includes("/rss/")) throw new Error("feed is down");
      if (url.endsWith("/broken")) throw new Error("page is down");
      return page(url.endsWith("/video") ? 20 : 300);
    });
    expect(sections.map(({ name, articles }) => [name, articles.map(({ title }) => title)])).toEqual([
      [kerala.name, ["Title newer", "Title older"]],
      [india.name, ["Title india"]],
    ]);
  });

  it("replaces unusable pages with the next ones, up to the limit", async () => {
    const paths = Array.from({ length: 20 }, (_, index) => `n${index}`);
    const read: string[] = [];
    const sections = await collectNews(since, async (url) => {
      if (url === kerala.feed) return feed(...paths.map((path, index) => item(path, index / 10)));
      if (url.includes("/rss/")) return feed();
      read.push(url);
      return page(url.endsWith("/n0") ? 20 : 300);
    });
    expect(sections[0].articles).toHaveLength(kerala.limit);
    expect(read).toHaveLength(kerala.limit + 1);
  });

  it("asks for 20 to 30 articles in total", () => {
    const total = SECTIONS.reduce((sum, { limit }) => sum + limit, 0);
    expect(total).toBeGreaterThanOrEqual(20);
    expect(total).toBeLessThanOrEqual(30);
  });

  it("never fetches from another site", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await expect(fetchPage("https://169.254.169.254/latest")).rejects.toThrow("Not a page on the news site");
    await expect(fetchPage(`${SITE}.example.com/`)).rejects.toThrow("Not a page on the news site");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("createDailyIssue", () => {
  const sections = [{ name: "A", articles: [{ title: "t", author: null, url: SITE, publishedAt: "", bodyXhtml: "<p/>" }] }];
  const query = vi.fn();
  const collect = vi.fn();
  beforeEach(() => {
    vi.resetAllMocks();
    db.saveIssue.mockResolvedValue(true);
    collect.mockResolvedValue(sections);
  });
  const hoursCovered = () => (now.getTime() - collect.mock.calls[0][0].getTime()) / HOUR;

  it("uses the date in India", () => {
    expect(indianDate(new Date("2026-12-27T18:29:00Z"))).toBe("2026-12-27");
    expect(indianDate(new Date("2026-12-27T18:31:00Z"))).toBe("2026-12-28");
  });

  it("covers one day the first time", async () => {
    db.listIssues.mockResolvedValue([]);
    expect(await createDailyIssue(query, now, collect)).toEqual({ date: "2026-12-28", articles: 1, created: true });
    expect(hoursCovered()).toBe(24);
  });

  it.each([
    [30, 30],
    [200, 48],
  ])("after an issue %i hours ago, covers %i hours", async (age, covered) => {
    db.listIssues.mockResolvedValue([{ date: "2026-12-26", articles: 9, createdAt: new Date(now.getTime() - age * HOUR) }]);
    await createDailyIssue(query, now, collect);
    expect(hoursCovered()).toBe(covered);
  });

  it("does nothing if today's issue exists", async () => {
    db.listIssues.mockResolvedValue([{ date: "2026-12-28", articles: 9, createdAt: now }]);
    expect(await createDailyIssue(query, now, collect)).toEqual({ date: "2026-12-28", articles: 9, created: false });
    expect(collect).not.toHaveBeenCalled();
  });

  it("does not save an empty issue", async () => {
    db.listIssues.mockResolvedValue([]);
    collect.mockResolvedValue([]);
    await expect(createDailyIssue(query, now, collect)).rejects.toThrow();
    expect(db.saveIssue).not.toHaveBeenCalled();
  });
});
