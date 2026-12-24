CREATE TABLE articles (
  id uuid PRIMARY KEY,
  url text NOT NULL,
  normalized_url text NOT NULL UNIQUE,
  title text NOT NULL,
  author text,
  site_name text,
  language text,
  published_at timestamptz,
  content_html text,
  word_count integer,
  raw_blob_key text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'failed')),
  error text,
  captured_at timestamptz NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  first_downloaded_at timestamptz
);

CREATE INDEX articles_saved_at ON articles (saved_at DESC, id);

CREATE TABLE device_tokens (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  scope text NOT NULL CHECK (scope IN ('save', 'read')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

-- A revoked name can be used again.
CREATE UNIQUE INDEX device_tokens_active_name ON device_tokens (name) WHERE revoked_at IS NULL;
