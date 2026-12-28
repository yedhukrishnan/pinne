import type { NewsSection } from "../news/collect.ts";
import type { Query } from "./client.ts";

/** One version of a day's issue. The first is version 1. */
export type IssueKey = { date: string; version: number };
export type IssueSummary = IssueKey & { articles: number; createdAt: Date };

const DAYS_KEPT = 7;

/** Newest first. */
export async function listIssues(query: Query): Promise<IssueSummary[]> {
  const rows = await query(
    `SELECT date::text AS date, version, created_at,
       (SELECT sum(jsonb_array_length(section->'articles')) FROM jsonb_array_elements(sections) AS section)::int AS articles
     FROM news_issues ORDER BY news_issues.date DESC, version DESC`,
  );
  return rows.map((row) => ({
    date: row.date as string,
    version: row.version as number,
    articles: row.articles as number,
    createdAt: new Date(row.created_at as string | Date),
  }));
}

export async function getIssue(
  query: Query,
  { date, version }: IssueKey,
): Promise<{ sections: NewsSection[]; createdAt: Date } | null> {
  const [row] = await query("SELECT sections, created_at FROM news_issues WHERE date = $1 AND version = $2", [
    date,
    version,
  ]);
  if (!row) return null;
  return { sections: row.sections as NewsSection[], createdAt: new Date(row.created_at as string | Date) };
}

/** The addresses in issues before a date, including the related ones they list. */
export async function listUsedUrls(query: Query, before: string): Promise<Set<string>> {
  const rows = await query(
    `SELECT DISTINCT used.url
     FROM news_issues,
       jsonb_array_elements(sections) AS section,
       jsonb_array_elements(section->'articles') AS article,
       LATERAL (
         SELECT article->>'url' AS url
         UNION ALL
         SELECT other->>'url' FROM jsonb_array_elements(coalesce(article->'related', '[]')) AS other
       ) AS used
     WHERE news_issues.date < $1`,
    [before],
  );
  return new Set(rows.map((row) => row.url as string));
}

/**
 * Returns false if this version already exists, and never replaces it. Also deletes
 * issues from all but the latest days.
 */
export async function saveIssue(
  query: Query,
  { date, version }: IssueKey,
  sections: NewsSection[],
  now: Date,
): Promise<boolean> {
  const rows = await query(
    `INSERT INTO news_issues (date, version, sections, created_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (date, version) DO NOTHING RETURNING date`,
    [date, version, JSON.stringify(sections), now.toISOString()],
  );
  await query(
    "DELETE FROM news_issues WHERE date NOT IN (SELECT DISTINCT date FROM news_issues ORDER BY date DESC LIMIT $1)",
    [DAYS_KEPT],
  );
  return rows.length > 0;
}
