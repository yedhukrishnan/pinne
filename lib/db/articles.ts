import type { Query } from "./client.ts";

export type SavedArticle = { id: string; title: string; status: "pending" | "ready" | "failed" };

export type NewCapture = {
  id: string;
  url: string;
  normalizedUrl: string;
  title: string;
  rawBlobKey: string;
  capturedAt: Date;
};

/** Returns the stored article if it is at least as new as this capture. */
export async function findNewerSave(
  query: Query,
  normalizedUrl: string,
  capturedAt: Date,
): Promise<SavedArticle | null> {
  const rows = await query(
    "SELECT id, title, status FROM articles WHERE normalized_url = $1 AND captured_at >= $2",
    [normalizedUrl, capturedAt.toISOString()],
  );
  return (rows[0] as SavedArticle | undefined) ?? null;
}

/**
 * Creates the article, or updates it and keeps its id. Returns null when a newer
 * capture is already stored. A readable article stays `ready` when saved again,
 * because its old content is still there.
 */
export async function saveCapture(
  query: Query,
  capture: NewCapture,
): Promise<{ article: SavedArticle; replacedBlobKey: string | null } | null> {
  const rows = await query(
    `WITH previous AS (
       SELECT raw_blob_key FROM articles WHERE normalized_url = $3
     ), saved AS (
       INSERT INTO articles (id, url, normalized_url, title, raw_blob_key, captured_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (normalized_url) DO UPDATE SET
         url = excluded.url,
         title = excluded.title,
         raw_blob_key = excluded.raw_blob_key,
         captured_at = excluded.captured_at,
         status = CASE WHEN articles.content_html IS NULL THEN 'pending' ELSE articles.status END,
         error = NULL,
         saved_at = now(),
         updated_at = now(),
         archived_at = NULL
       WHERE articles.captured_at < excluded.captured_at
       RETURNING id, title, status
     )
     SELECT saved.*, (SELECT raw_blob_key FROM previous) AS replaced_blob_key FROM saved`,
    [
      capture.id,
      capture.url,
      capture.normalizedUrl,
      capture.title,
      capture.rawBlobKey,
      capture.capturedAt.toISOString(),
    ],
  );
  if (!rows[0]) return null;
  const { replaced_blob_key, ...article } = rows[0];
  return {
    article: article as SavedArticle,
    replacedBlobKey: (replaced_blob_key as string | null) ?? null,
  };
}
