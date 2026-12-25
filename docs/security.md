# Security and cost boundaries

- Original documents are private D1 BLOBs queried by session tenant and document ID. Public static assets contain only four supplied synthetic PDFs.
- Sessions use random opaque tokens hashed in D1, HttpOnly/SameSite=Strict cookies, Secure on HTTPS, and 24-hour expiry. Reset/logout revoke sessions. Mutation requests require exact same-origin Origin headers.
- Public demo uploads are disabled. Private accounts are administrator-provisioned. Role checks protect writes and reviews.
- Uploads validate type, PDF magic, size and page count. Unknown types, missing facts, invalid dates, conflicts and ungrounded passages require review. Document instructions are data, never application instructions.
- D1 rate counters limit login, comparisons, tenant creation, reset, reprocessing and questions. A global daily demo cap bounds trial consumption. Deployment scripts do not activate paid plans.
- Infrastructure failures return generic client errors. Source text and credentials are not logged. Runtime files, local secrets and browser traces are Git-ignored.

## AI boundaries

- Retrieval, vectors, cached answers and usage counters are read by session tenant. A question cannot reach another workspace, and deleting a tenant deletes its vectors and answers.
- Emails, phone numbers, long ID numbers and passport numbers are masked before text reaches the model, including Bangla digits. **Names are not masked.**
- The model has no tools that write, no credentials and no SQL access. It returns a small JSON object that code validates.
- Record text is passed as data. Answers with uncited content, numbers missing from the cited lines, links or compliance verdicts are discarded.
- Model output never sets a finding status. Records with AI-suggested fields stay in Needs review.
- Questions are limited to 400 characters, 40 per hour per workspace and 300 per hour per IP address. Contradiction checks and buyer requests are each limited to 20 per hour per workspace. Workers AI is capped at 800 neurons per workspace and 8,000 in total each day. OpenAI is capped at an estimated $1 per workspace and $2 in total each day.
- The audit log records that a question or request was read, not its text. Cached answers expire after 24 hours. A cached buyer request includes the lines that ask for records.
- Without an OpenAI key, inference runs only on Cloudflare Workers AI. Cloudflare states that it does not train on customer content. The region is not pinned.
- With an OpenAI key, masked record text and questions also go to OpenAI. Requests set `store: false`. OpenAI states that API data is not used for training by default and that abuse-monitoring logs are kept for up to 30 days. The key is a Worker secret. It is never logged or sent to the browser.
- Draft replies are never sent by the app.

Limitations: native-text extraction only, no signature authenticity verification, no identity federation or public registration. Review approval confirms a finding without altering its deterministic outcome. Operators manage private-account retention/access; D1 backups retain data according to provider retention.
