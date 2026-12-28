import { strFromU8, unzipSync } from "fflate";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ listIssues: vi.fn(), listUsedUrls: vi.fn(), saveIssue: vi.fn() }));
vi.mock("@/lib/db/news", () => db);

import { collectNews, fetchPage } from "@/lib/news/collect";
import { parseFeed } from "@/lib/news/feed";
import { createIssue, indianDate } from "@/lib/news/issue";
import { buildIssueEpub, issueName, issueTitle, parseIssueName } from "@/lib/news/epub";
import { MAGAZINE, SECTIONS, SITE } from "@/lib/news/mathrubhumi";
import { groupStories } from "@/lib/news/stories";

const HOUR = 3_600_000;
const now = new Date("2026-12-28T00:20:00Z");
const item = (path: string, hoursAgo: number) =>
  `<item><title><![CDATA[Title ${path}]]></title><link>${SITE}/${path}</link><pubDate>${new Date(now.getTime() - hoursAgo * HOUR).toUTCString()}</pubDate></item>`;
const feed = (...items: string[]) => `<?xml version="1.0"?><rss><channel>${items.join("")}</channel></rss>`;
const page = (length = 300) => `<html><body><div id="article-body"><p>${"x".repeat(length)}</p></div></body></html>`;
const ago = (hours: number) => new Date(now.getTime() - hours * HOUR);
const collect = (fetchText: typeof fetchPage, skip?: Set<string>) =>
  collectNews({ since: ago(24), fillSince: ago(48), magazineSince: ago(7 * 24), skip, fetchText });

describe("parseFeed", () => {
  it("reads items and skips incomplete ones", () => {
    const items = parseFeed(feed(item("a", 1), "<item><title>No link</title></item>"));
    expect(items).toEqual([{ title: "Title a", url: `${SITE}/a`, publishedAt: new Date(now.getTime() - HOUR) }]);
  });
});

describe("collectNews", () => {
  const [kerala, india] = SECTIONS;

  it("takes recent articles, newest first and older ones last, without repeats, videos or broken pages", async () => {
    const sections = await collect(async (url) => {
      if (url === kerala.feed) return feed(item("older", 5), item("newer", 1), item("yesterday", 30), item("too-old", 50), item("video", 2));
      if (url === india.feed) return feed(item("newer", 1), item("broken", 1), item("india", 1));
      if (url.includes("/rss/")) throw new Error("feed is down");
      if (url.endsWith("/broken")) throw new Error("page is down");
      return page(url.endsWith("/video") ? 20 : 300);
    });
    expect(sections.map(({ name, articles }) => [name, articles.map(({ title }) => title)])).toEqual([
      [kerala.name, ["Title newer", "Title older", "Title yesterday"]],
      [india.name, ["Title india"]],
    ]);
  });

  it("replaces unusable pages with the next ones, up to the limit", async () => {
    const paths = Array.from({ length: 20 }, (_, index) => `n${index}`);
    const read: string[] = [];
    const sections = await collect(async (url) => {
      if (url === kerala.feed) return feed(...paths.map((path, index) => item(path, index / 10)));
      if (url.includes("/rss/")) return feed();
      read.push(url);
      return page(url.endsWith("/n0") ? 20 : 300);
    });
    expect(sections[0].articles).toHaveLength(kerala.limit);
    expect(read).toHaveLength(kerala.limit + 1);
  });

  it("asks for about 40 articles in total", () => {
    const total = SECTIONS.reduce((sum, { limit }) => sum + limit, 0) + MAGAZINE.topics.length * MAGAZINE.limit;
    expect(total).toBe(42);
  });

  it("puts the biggest story first, once, with the others as related", async () => {
    const story = ["flood-river-one", "flood-river-two", "flood-river-video"];
    const [section] = await collect(async (url) => {
      if (url === kerala.feed) return feed(item("single", 1), item(story[0], 2), item(story[1], 3));
      if (url === india.feed) return feed(item(story[2], 1));
      if (url.includes("/rss/")) return feed();
      return page(url.endsWith("video") ? 20 : 300);
    });
    expect(section.name).toBe(kerala.name);
    expect(section.articles.map(({ url }) => url)).toEqual([`${SITE}/${story[0]}`, `${SITE}/single`]);
    expect(section.articles[0].related?.map(({ url }) => url).sort()).toEqual([`${SITE}/${story[1]}`, `${SITE}/${story[2]}`].sort());
    expect(section.articles[1].related).toBeUndefined();
  });

  it("adds two magazine articles per topic from the last week, without used or unwanted ones", async () => {
    const [topic] = MAGAZINE.topics;
    const sections = await collect(async (url) => {
      if (url === topic.feed) {
        return feed(item("used", 1), item("podcast/x", 1), item("books-new-offer-abc", 1), item("p", 50), item("q", 60), item("r", 70));
      }
      return url.includes("/rss/") ? feed() : page();
    }, new Set([`${SITE}/used`]));
    expect(sections).toHaveLength(1);
    expect(sections[0].name).toBe(MAGAZINE.name);
    expect(sections[0].articles.map(({ url, topic }) => [url, topic])).toEqual([
      [`${SITE}/p`, topic.name],
      [`${SITE}/q`, topic.name],
    ]);
  });

  it("never fetches from another site", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await expect(fetchPage("https://169.254.169.254/latest")).rejects.toThrow("Not a page on the news site");
    await expect(fetchPage(`${SITE}.example.com/`)).rejects.toThrow("Not a page on the news site");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("groupStories", () => {
  const story = (slug: string, title = "") => ({ title, url: `${SITE}/news/${slug}-ab12cd34`, publishedAt: now });
  const groups = (...items: ReturnType<typeof story>[]) =>
    groupStories(items).map((group) => group.map(({ url }) => url.slice(`${SITE}/news/`.length, -9)).sort());

  it("does not join articles that share only common words or one other word", () => {
    expect(groups(story("kerala-police-court-harbour"), story("kerala-police-court-harbour-x"))).toHaveLength(2);
  });

  it("matches Malayalam words with different endings", () => {
    expect(groups(story("one", "തുറമുഖത്തിന്റെ വികസനം"), story("two", "തുറമുഖത്തിൽ വികസനത്തിന്"))).toHaveLength(1);
  });

  it("does not chain stories through one article in the middle", () => {
    const result = groups(story("alpha-bravo-one"), story("alpha-bravo-gamma-delta"), story("gamma-delta-two"));
    expect(result).toHaveLength(2);
  });

  it("adds a single article that has the name a big story is about", () => {
    const result = groups(story("ramanathan-bridge-a"), story("ramanathan-bridge-b"), story("ramanathan-bridge-c"), story("ramanathan-poems"));
    expect(result).toHaveLength(1);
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

  it("leads with the biggest story and lists the related headlines with it", () => {
    const related = [{ title: "Other & more", url: `${SITE}/other?a=1&b=2` }];
    const book = unzipSync(
      buildIssueEpub(
        { date: "2026-12-28", version: 1 },
        [
          { name: "One", articles: [article("A1")] },
          { name: "Two", articles: [{ ...article("B1"), related }, { ...article("B2"), topic: "Topic" }] },
        ],
        now,
      ),
    );
    const links = [...strFromU8(book["OEBPS/front.xhtml"]).matchAll(/<a href="article-(\d)/g)].map(([, number]) => number);
    expect(links).toEqual(["2", "1", "3"]);
    expect(strFromU8(book["OEBPS/article-2.xhtml"])).toContain(`<a href="${SITE}/other?a=1&amp;b=2">Other &amp; more</a>`);
    expect(strFromU8(book["OEBPS/article-3.xhtml"])).toContain("Topic · 2/2");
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
    db.listUsedUrls.mockResolvedValue(new Set(["used"]));
    collect.mockResolvedValue(sections);
  });
  const hoursCovered = () => (now.getTime() - collect.mock.calls[0][0].since.getTime()) / HOUR;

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
    [12, 24],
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
    expect(db.listUsedUrls).toHaveBeenCalledWith(query, "2026-12-28");
    expect(collect.mock.calls[0][0].skip).toEqual(new Set(["used"]));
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
