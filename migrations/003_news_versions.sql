-- A day can have several versions of its issue.
ALTER TABLE news_issues ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE news_issues DROP CONSTRAINT news_issues_pkey;
ALTER TABLE news_issues ADD PRIMARY KEY (date, version);
