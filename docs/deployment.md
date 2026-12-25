# Cloudflare Workers Free deployment

[FactoryProof AI](https://factoryproof-ai.aryan-sharar.workers.dev) runs on Workers Free. The default deployment uses D1, Queues, Workers AI, static assets and hourly cleanup as configured in `apps/web/wrangler.jsonc`.

The Worker `factoryproof-ai` uses D1 `factoryproof-mvp` and Queue `factoryproof-extraction`.

## GitHub Actions

1. In [Actions variables](https://github.com/PhewwcCoder/factoryproof-ai/settings/variables/actions), set the repository variable `CLOUDFLARE_ACCOUNT_ID` to the account that owns the Worker. This is separate from the D1 database ID.
2. Create a dedicated [Cloudflare deployment token](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) scoped to this account. Grant edit access for Workers Scripts, D1 migrations and Queues. Store the token directly in [GitHub Actions secrets](https://github.com/PhewwcCoder/factoryproof-ai/settings/secrets/actions/new) as `CLOUDFLARE_API_TOKEN`. Never commit a token or copy a local Wrangler login into GitHub.
3. Open [Verify and deploy FactoryProof](https://github.com/PhewwcCoder/factoryproof-ai/actions/workflows/ci.yml) and select **Run workflow** on `main` after setting the secret. Saving a secret alone does not trigger a run.

The [workflow](../.github/workflows/ci.yml) verifies pushes and pull requests. Only the current tip of `main` can deploy after verification. Production jobs run one at a time. Missing credentials produce a warning in the verification summary and skip deployment. To confirm a release, check that the **deploy** job succeeded, then open the [live health check](https://factoryproof-ai.aryan-sharar.workers.dev/api/health) and try the sample workspace.

## Manual release

```sh
cd apps/web
npm ci
npx wrangler whoami
npm run build
npm run db:remote
npm run deploy -- --skip-build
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

The demo requires no application secrets. GitHub deployment credentials are separate from the optional model key and private account passwords.

Private accounts: from `apps/web`, set `FACTORYPROOF_PASSWORD` locally and run `node scripts/provision-user.mjs email tenant-name role`. This provisions locally by default; append `--remote` for production. The password is salted/hashed, never printed, and temporary SQL is removed.

After deployment, set `BASE_URL` to the emitted HTTPS URL and run `npm run test:e2e`. This tests the real unauthenticated browser journey, every golden outcome, PDFs, downloads, tenant isolation, CSRF denial and reset. CLI upload success alone is not deployment verification.

Private D1 originals are limited to 1 MB, below D1's 2 MB row limit. The app caps new demo tenants at 100/day, expires them after 24 hours, and cleans hourly. Free platform quotas must cause an error rather than trigger a paid upgrade. Do not activate billing to work around quotas without a new user instruction.

References: [vinext Workers](https://vinext.dev/docs/deploying/cloudflare), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [Queues free allowance](https://developers.cloudflare.com/queues/platform/pricing/), [R2 activation](https://developers.cloudflare.com/r2/get-started/).
