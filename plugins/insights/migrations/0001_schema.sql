-- SalBot Insights warehouse. Times are Unix milliseconds; dates are YYYY-MM-DD in the
-- Page's report timezone or the ad account's timezone. IDs are Meta's own.

-- Where each collector stands for one Page or ad account. A collector commits each Graph
-- response together with its next state; version guards against two runs at once.
CREATE TABLE sync_state (
  scope_id TEXT NOT NULL,
  dataset TEXT NOT NULL CHECK (dataset IN ('inbox', 'content', 'ads')),
  state TEXT NOT NULL,
  version INTEGER NOT NULL,
  -- Activity before this time has been read (inbox/content), or the ads data read time.
  complete_as_of INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (scope_id, dataset)
);

CREATE TABLE sync_attempts (
  id TEXT PRIMARY KEY,
  scope_id TEXT NOT NULL,
  dataset TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'complete', 'partial', 'error')),
  requests INTEGER NOT NULL,
  error TEXT,
  started_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE INDEX sync_attempts_scope ON sync_attempts(scope_id, dataset, started_at DESC);

-- Inbox -------------------------------------------------------------------------------

CREATE TABLE pages (id TEXT PRIMARY KEY, name TEXT NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE conversations (
  page_id TEXT NOT NULL,
  id TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (page_id, id)
);

CREATE TABLE messages (
  page_id TEXT NOT NULL,
  id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  sender_id TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound', 'unknown')),
  text TEXT NOT NULL,
  has_attachments INTEGER NOT NULL,
  -- Meta's notice in the text: 'ads' (reply to an ad), 'comment' (reply to a Page comment).
  marker TEXT,
  PRIMARY KEY (page_id, id)
);
CREATE INDEX messages_thread ON messages(page_id, conversation_id, created_at, id);
CREATE INDEX messages_period ON messages(page_id, created_at);

-- Vietnamese phone numbers customers wrote in inbound messages.
CREATE TABLE message_phones (
  page_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  phone TEXT NOT NULL,
  PRIMARY KEY (page_id, message_id, phone),
  FOREIGN KEY (page_id, message_id) REFERENCES messages(page_id, id) ON DELETE CASCADE
);

-- Exactly what the AI read before judging a conversation.
CREATE TABLE review_contexts (
  hash TEXT PRIMARY KEY,
  page_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  selection TEXT NOT NULL,
  newest_at INTEGER NOT NULL,
  partial INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE judgements (
  id TEXT PRIMARY KEY,
  context_hash TEXT NOT NULL REFERENCES review_contexts(hash) ON DELETE CASCADE,
  page_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  negative INTEGER NOT NULL,
  spam INTEGER NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('urgent', 'high', 'normal', 'low')),
  next_step TEXT NOT NULL,
  evidence TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX judgements_thread ON judgements(page_id, conversation_id, created_at DESC);

-- Content ------------------------------------------------------------------------------

CREATE TABLE posts (
  page_id TEXT NOT NULL,
  id TEXT NOT NULL,
  published_at INTEGER NOT NULL,
  text TEXT NOT NULL,
  url TEXT,
  PRIMARY KEY (page_id, id)
);
CREATE INDEX posts_period ON posts(page_id, published_at);

-- Lifetime counts as Meta reported them at read_at.
CREATE TABLE post_metrics (
  page_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  read_at INTEGER NOT NULL,
  reactions INTEGER,
  comments INTEGER,
  shares INTEGER,
  -- Unique people who saw the post, times it was seen, video plays of 3 seconds or more.
  viewers INTEGER,
  views INTEGER,
  video_views INTEGER,
  PRIMARY KEY (page_id, post_id, read_at)
);

CREATE TABLE post_labels (
  page_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  taxonomy_hash TEXT NOT NULL,
  taxonomy TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  labels TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (page_id, post_id, taxonomy_hash)
);

-- Ads ----------------------------------------------------------------------------------

CREATE TABLE ad_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  -- Digits of the currency's minor unit; money columns are integers in that unit.
  decimals INTEGER NOT NULL,
  timezone TEXT NOT NULL,
  status INTEGER,
  disable_reason INTEGER,
  balance_minor INTEGER,
  spend_cap_minor INTEGER,
  amount_spent_minor INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE TABLE adsets (
  account_id TEXT NOT NULL,
  id TEXT NOT NULL,
  campaign_id TEXT,
  name TEXT NOT NULL,
  status TEXT,
  effective_status TEXT,
  daily_budget_minor INTEGER,
  lifetime_budget_minor INTEGER,
  -- Meta's updated_time: a change after a system pause blocks reopening.
  changed_at INTEGER,
  PRIMARY KEY (account_id, id)
);

CREATE TABLE ad_days (
  account_id TEXT NOT NULL,
  ad_id TEXT NOT NULL,
  date TEXT NOT NULL,
  adset_id TEXT,
  campaign_id TEXT,
  name TEXT NOT NULL,
  -- The Page post the creative promotes, from Meta's story ID; never guessed.
  post_page_id TEXT,
  post_id TEXT,
  spend_minor INTEGER,
  impressions INTEGER,
  clicks INTEGER,
  reach INTEGER,
  actions TEXT NOT NULL,
  action_values_minor TEXT NOT NULL,
  PRIMARY KEY (account_id, ad_id, date)
);
CREATE INDEX ad_days_period ON ad_days(account_id, date, adset_id);
CREATE INDEX ad_days_post ON ad_days(post_page_id, post_id);

-- Guard rules the user agreed on, per ad account.
CREATE TABLE ad_rules (account_id TEXT PRIMARY KEY, rules TEXT NOT NULL, updated_at INTEGER NOT NULL);

-- Every ad set status change, written as pending before the call to Meta.
CREATE TABLE ad_actions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  adset_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('pause', 'resume')),
  reason TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'done', 'failed', 'ambiguous')),
  -- The ad set's updated_time Meta reported right after the change.
  verified_changed_at INTEGER,
  pause_id TEXT REFERENCES ad_actions(id),
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX ad_actions_account ON ad_actions(account_id, action, status, date);

PRAGMA user_version = 1;
