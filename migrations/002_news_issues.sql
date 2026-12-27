-- One daily news issue. The EPUB is built from this on request, like the articles.
CREATE TABLE news_issues (
  date date PRIMARY KEY,
  sections jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
