# Cloudflare Workers Free deployment

The user's final free-only constraint overrides the earlier R2 preference. No R2 subscription, paid Workers upgrade, or paid model calls are configured. `apps/web/wrangler.jsonc` declares D1, Queues, Workers AI, static assets and hourly cleanup.

Resources: D1 `factoryproof-mvp` (`bcc3c340-534e-4fb8-9958-93ddf3c615a7`), Queue `factoryproof-extraction`, Worker `factoryproof-ai`.

```sh
cd apps/web
npm ci
npx wrangler whoami
npm run db:remote
npm run build
npm run deploy
```

`npm run db:remote` must finish before `npm run deploy`: migration `0003_knowledge_index.sql` adds the tables that Ask records needs. Documents processed before the upgrade have no vectors until they are reprocessed. Keyword search covers them.

Workers AI needs no key. The free allowance is 10,000 neurons a day, resetting at 00:00 UTC, and local development uses the same allowance. The app stops calling the model at 8,000. On Workers Free, going over the allowance returns an error, not a bill. On a paid plan it would be billed, so check the cap before changing plans.

### Optional OpenAI key

Without a key, nothing is sent to OpenAI. Buy prepaid credit with auto-recharge off, create a key, then type it into this prompt from `apps/web`. Do not put it in chat, code or Git:

```sh
npx wrangler secret put OPENAI_API_KEY
```

For local use, put `OPENAI_API_KEY=...` in `apps/web/.dev.vars`, which Git ignores, then run `npm run build` and `npm start`. Run `node scripts/evaluate-assistant.mjs`: the last line names the model that answered and the estimated cost. `npx wrangler secret delete OPENAI_API_KEY` returns to Workers AI only. The daily caps are `DAILY_MICROS` and `TENANT_DAILY_MICROS` in `server/ai/model.ts`.

For another account, sign in using `wrangler login`, create a D1 database and queue, and update the database ID. Do not modify unrelated resources. Local migrations and preview both use `.wrangler/state`; the start script sets this explicitly.

The demo requires no application secrets. CI deployment needs `CLOUDFLARE_ACCOUNT_ID` and a scoped `CLOUDFLARE_API_TOKEN` in GitHub secrets. The supplied CI validates source and builds; it does not automatically deploy. Never commit credentials.

Private accounts: from `apps/web`, set `FACTORYPROOF_PASSWORD` locally and run `node scripts/provision-user.mjs email tenant-name role`. This provisions locally by default; append `--remote` for production. The password is salted/hashed, never printed, and temporary SQL is removed.

After deployment, set `BASE_URL` to the emitted HTTPS URL and run `npm run test:e2e`. This tests the real unauthenticated browser journey, every golden outcome, PDFs, downloads, tenant isolation, CSRF denial and reset. CLI upload success alone is not deployment verification.

Private D1 originals are limited to 1 MB, below D1's 2 MB row limit. The app caps new demo tenants at 100/day, expires them after 24 hours, and cleans hourly. Free platform quotas must cause an error rather than trigger a paid upgrade. Do not activate billing to work around quotas without a new user instruction.

References: [vinext Workers](https://vinext.dev/docs/deploying/cloudflare), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [Queues free allowance](https://developers.cloudflare.com/queues/platform/pricing/), [R2 activation](https://developers.cloudflare.com/r2/get-started/).
