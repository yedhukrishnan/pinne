import { strFromU8, unzipSync } from "fflate";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ listIssues: vi.fn(), saveIssue: vi.fn() }));
vi.mock("@/lib/db/news", () => db);

import { collectNews, fetchPage } from "@/lib/news/collect";
import { parseFeed } from "@/lib/news/feed";
import { createIssue, indianDate } from "@/lib/news/issue";
import { buildIssueEpub, issueName, issueTitle, parseIssueName } from "@/lib/news/epub";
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

describe("issue names", () => {
  it.each([
    [{ date: "2026-12-28", version: 1 }, "2026-12-28", "Mathrubhumi, 28 December 2026"],
    [{ date: "2026-12-28", version: 2 }, "2026-12-28-2", "Mathrubhumi, 28 December 2026 (version 2)"],
  ])("names %o", (issue, name, title) => {
    expect(issueName(issue)).toBe(name);
    expect(parseIssueName(name)).toEqual(issue);
    expect(issueTitle(issue)).toBe(title);
  });

  it.each(["", "2026-13-40", "2026-12-28-0", "2026-12-28-x", "x2026-12-28"])("refuses %j", (name) => {
    expect(parseIssueName(name)).toBeNull();
  });
});

describe("buildIssueEpub", () => {
  const article = (title: string) => ({
    title,
    author: null,
    url: SITE,
    publishedAt: now.toISOString(),
    bodyXhtml: `<p>${"word &amp; ".repeat(60)}</p>`,
  });
  const files = unzipSync(
    buildIssueEpub(
      { date: "2026-12-28", version: 1 },
      [
        { name: "One", articles: [article("A <1>"), article("A2"), article("A3")] },
        { name: "Empty", articles: [] },
        { name: "Two", articles: [article("B1")] },
      ],
      now,
    ),
  );
  const front = strFromU8(files["OEBPS/front.xhtml"]);

  it("puts the lead and one story from each section on the front page", () => {
    const links = [...front.matchAll(/<a href="([^"]+)">([^<]+)/g)].map(([, file, title]) => [file, title]);
    expect(links.slice(0, 3)).toEqual([
      ["article-1.xhtml", "A &lt;1&gt;"],
      ["article-2.xhtml", "A2"],
      ["article-4.xhtml", "B1"],
    ]);
    expect(front).not.toContain("Empty");
    expect(front).toMatch(/word &amp; word …|&amp; …/); // the excerpt never cuts an entity
  });

  it("links each article to the next one, except the last", () => {
    expect(strFromU8(files["OEBPS/article-3.xhtml"])).toContain('<a href="article-4.xhtml">B1</a>');
    expect(strFromU8(files["OEBPS/article-4.xhtml"])).not.toContain('href="article-');
  });
});

describe("createIssue", () => {
  const sections = [{ name: "A", articles: [{ title: "t", author: null, url: SITE, publishedAt: "", bodyXhtml: "<p/>" }] }];
  const query = vi.fn();
  const collect = vi.fn();
  const issue = (date: string, version: number, hoursAgo: number) => ({
    date,
    version,
    articles: 9,
    createdAt: new Date(now.getTime() - hoursAgo * HOUR),
  });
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
    expect(await createIssue(query, { now, collect })).toEqual({
      date: "2026-12-28",
      version: 1,
      articles: 1,
      created: true,
    });
    expect(hoursCovered()).toBe(24);
  });

  it.each([
    [30, 30],
    [200, 48],
  ])("after an issue %i hours ago, covers %i hours", async (age, covered) => {
    db.listIssues.mockResolvedValue([issue("2026-12-26", 1, age)]);
    await createIssue(query, { now, collect });
    expect(hoursCovered()).toBe(covered);
  });

  it("adds a version that covers the same time as the first one", async () => {
    db.listIssues.mockResolvedValue([
      issue("2026-12-28", 2, 1),
      issue("2026-12-28", 1, 2),
      issue("2026-12-27", 2, 10),
      issue("2026-12-27", 1, 24),
    ]);
    expect(await createIssue(query, { now, collect })).toMatchObject({ version: 3, created: true });
    expect(db.saveIssue.mock.calls[0][1]).toEqual({ date: "2026-12-28", version: 3 });
    expect(hoursCovered()).toBe(24);
  });

  it("does nothing on a scheduled run if today has an issue", async () => {
    db.listIssues.mockResolvedValue([issue("2026-12-28", 1, 0)]);
    expect(await createIssue(query, { now, collect, oncePerDay: true })).toMatchObject({ version: 1, created: false });
    expect(collect).not.toHaveBeenCalled();
  });

  it("does not save an empty issue", async () => {
    db.listIssues.mockResolvedValue([]);
    collect.mockResolvedValue([]);
    await expect(createIssue(query, { now, collect })).rejects.toThrow();
    expect(db.saveIssue).not.toHaveBeenCalled();
  });
});
