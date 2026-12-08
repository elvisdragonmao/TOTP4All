CREATE TABLE users (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'github')),
  subject TEXT NOT NULL,
  display_name TEXT NOT NULL,
  account_label TEXT NOT NULL,
  emails TEXT NOT NULL CHECK (json_valid(emails)),
  UNIQUE (provider, subject)
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE oauth_flows (
  state_hash TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'github')),
  verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  return_to TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX oauth_flows_expiry ON oauth_flows(expires_at);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  account TEXT NOT NULL DEFAULT '',
  cipher_secret TEXT NOT NULL,
  algorithm TEXT NOT NULL CHECK (algorithm IN ('SHA1', 'SHA256', 'SHA512')),
  digits INTEGER NOT NULL CHECK (digits IN (6, 8)),
  period INTEGER NOT NULL CHECK (period BETWEEN 1 AND 300),
  access TEXT NOT NULL DEFAULT 'restricted' CHECK (access IN ('restricted', 'authenticated', 'public')),
  link_hash TEXT NOT NULL UNIQUE,
  cipher_link TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX items_owner ON items(owner_id, created_at);

CREATE TABLE grants (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('email', 'google', 'github')),
  target TEXT NOT NULL,
  label TEXT NOT NULL,
  UNIQUE (item_id, kind, target)
);

CREATE TABLE saved_links (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  link_hash TEXT NOT NULL,
  PRIMARY KEY (user_id, item_id)
);
CREATE INDEX saved_links_item ON saved_links(item_id);

CREATE INDEX grants_target ON grants(kind, target, item_id);
