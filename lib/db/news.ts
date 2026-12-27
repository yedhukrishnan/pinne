import type { NewsSection } from "../news/collect.ts";
import type { Query } from "./client.ts";

export type IssueSummary = { date: string; articles: number; createdAt: Date };

const KEEP = 7;

/** Newest first. */
export async function listIssues(query: Query): Promise<IssueSummary[]> {
  const rows = await query(
    `SELECT date::text AS date, created_at,
       (SELECT sum(jsonb_array_length(section->'articles')) FROM jsonb_array_elements(sections) AS section)::int AS articles
     FROM news_issues ORDER BY news_issues.date DESC LIMIT $1`,
    [KEEP],
  );
  return rows.map((row) => ({
    date: row.date as string,
    articles: row.articles as number,
    createdAt: new Date(row.created_at as string | Date),
  }));
}

export async function getIssue(
  query: Query,
  date: string,
): Promise<{ sections: NewsSection[]; createdAt: Date } | null> {
  const [row] = await query("SELECT sections, created_at FROM news_issues WHERE date = $1", [date]);
  if (!row) return null;
  return { sections: row.sections as NewsSection[], createdAt: new Date(row.created_at as string | Date) };
}

/** Returns false if the issue already exists. Also deletes all but the latest issues. */
export async function saveIssue(query: Query, date: string, sections: NewsSection[], now: Date): Promise<boolean> {
  const rows = await query(
    "INSERT INTO news_issues (date, sections, created_at) VALUES ($1, $2, $3) ON CONFLICT (date) DO NOTHING RETURNING date",
    [date, JSON.stringify(sections), now.toISOString()],
  );
  await query(
    "DELETE FROM news_issues WHERE date NOT IN (SELECT date FROM news_issues ORDER BY date DESC LIMIT $1)",
    [KEEP],
  );
  return rows.length > 0;
}
