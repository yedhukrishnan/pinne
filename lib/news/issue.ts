import type { Query } from "../db/client.ts";
import { listIssues, listUsedUrls, saveIssue, type IssueKey } from "../db/news.ts";
import { collectNews } from "./collect.ts";

const HOUR = 3_600_000;

/** The date in India, as YYYY-MM-DD. */
export const indianDate = (time: Date) => new Date(time.getTime() + 5.5 * HOUR).toISOString().slice(0, 10);

export type IssueResult = IssueKey & { articles: number; created: boolean };

type Options = {
  /** Do nothing if today already has an issue. Used for scheduled runs, which can repeat. */
  oncePerDay?: boolean;
  now?: Date;
  collect?: typeof collectNews;
};

/**
 * Creates an issue for today, as a new version if there already is one. Every version
 * covers the time since the first issue of the previous day that has one, so a missed
 * day is caught up. That is at least one day and at most two, and
 * older news from those two days only fills empty places. Articles from earlier days
 * are left out, but versions of the same day can share them.
 */
export async function createIssue(
  query: Query,
  { oncePerDay = false, now = new Date(), collect = collectNews }: Options = {},
): Promise<IssueResult> {
  const date = indianDate(now);
  const issues = await listIssues(query); // newest first
  const latestToday = issues.find((issue) => issue.date === date);
  if (latestToday && oncePerDay) {
    return { date, version: latestToday.version, articles: latestToday.articles, created: false };
  }

  const previousDate = issues.find((issue) => issue.date < date)?.date;
  const previous = issues.findLast((issue) => issue.date === previousDate);
  const age = previous ? now.getTime() - previous.createdAt.getTime() : 0;
  const sections = await collect({
    since: new Date(now.getTime() - Math.min(Math.max(age, 24 * HOUR), 48 * HOUR)),
    fillSince: new Date(now.getTime() - 48 * HOUR),
    magazineSince: new Date(now.getTime() - 7 * 24 * HOUR),
    skip: await listUsedUrls(query, date),
  });
  const articles = sections.reduce((total, section) => total + section.articles.length, 0);
  if (!articles) throw new Error("No articles were found");

  const version = (latestToday?.version ?? 0) + 1;
  return { date, version, articles, created: await saveIssue(query, { date, version }, sections, now) };
}
