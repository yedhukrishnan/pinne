import { listIssues, saveIssue } from "../db/news.ts";
import type { Query } from "../db/client.ts";
import { collectNews } from "./collect.ts";

const HOUR = 3_600_000;

/** The date in India, as YYYY-MM-DD. */
export const indianDate = (time: Date) => new Date(time.getTime() + 5.5 * HOUR).toISOString().slice(0, 10);

export type IssueResult = { date: string; articles: number; created: boolean };

/**
 * Creates today's issue, unless it already exists. It covers everything since the last
 * issue, so a missed day is caught up, but goes back at most two days.
 */
export async function createDailyIssue(query: Query, now = new Date(), collect = collectNews): Promise<IssueResult> {
  const date = indianDate(now);
  const [latest] = await listIssues(query);
  if (latest?.date === date) return { date, articles: latest.articles, created: false };

  const age = latest ? now.getTime() - latest.createdAt.getTime() : 24 * HOUR;
  const sections = await collect(new Date(now.getTime() - Math.min(age, 48 * HOUR)));
  const articles = sections.reduce((total, section) => total + section.articles.length, 0);
  if (!articles) throw new Error("No articles were found");
  return { date, articles, created: await saveIssue(query, date, sections, now) };
}
