-- One compact embedding row per document. Passage text stays in the tenant's own record.
CREATE TABLE IF NOT EXISTS knowledge_index (
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 document_id TEXT NOT NULL, revision TEXT NOT NULL,
 vectors TEXT NOT NULL CHECK(json_valid(vectors)),
 PRIMARY KEY(tenant_id,document_id)
);
-- Repeated questions reuse the saved answer until a record or rule changes.
CREATE TABLE IF NOT EXISTS ai_answers (
 tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
 key TEXT NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), expires_at INTEGER NOT NULL,
 PRIMARY KEY(tenant_id,key)
);
CREATE INDEX ai_answers_expiry ON ai_answers(expires_at);
