# Cloudflare setup

## GitHub Pages (keep using this now)

1. In GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**. The workflow at `.github/workflows/deploy-pages.yml` publishes only the built `dist/` static frontend.
2. Push to `main` or run the workflow manually to publish. The app uses relative asset paths and tab-based client-side navigation; it has no URL routes that require a GitHub Pages rewrite.

## Cloudflare Workers, D1, and Access

1. When you are ready, optionally make the GitHub repository private, then connect it to Cloudflare Workers & Pages. Deploy the Worker with Static Assets using `npm run build` first; `wrangler.jsonc` points its assets directory to `./dist`.
2. Create D1 with `npx wrangler d1 create shooting-log-db`. Copy the returned database ID into `database_id` in `wrangler.jsonc`, then apply the schema with `npm run db:migrate:remote`.
3. Enable the Zero Trust Free plan. Choose an identity provider and create an Access application/policy protecting both the production Worker URL and its preview URLs. Set the Worker variables `TEAM_DOMAIN` to your team domain (for example `https://<team>.cloudflareaccess.com`) and `POLICY_AUD` to the Access application's audience tag. These values may be set in `wrangler.jsonc` or as Worker environment variables; never commit real credentials.
4. Test locally with `cp .dev.vars.example .dev.vars`, `npm run build`, and `npm run dev`. The development identity bypass works only with `ENVIRONMENT=local`, `ALLOW_DEV_AUTH=true`, and `DEV_USER_EMAIL` configured in `.dev.vars`; it is refused outside local mode.
5. After Access and D1 are ready, edit `public/config.js`: set `cloudSyncEnabled` to `true` and `apiBasePath` to `"/api"`. Build and deploy with `npm run build` and `npm run deploy`, open the Worker URL, sign in through Access, then use **Import JSON** in Settings to import a shoot JSON file or merge an existing Range Day full backup. Local IndexedDB remains the working cache, and disconnected edits queue for retry.
6. Keep occasional backups with the app's **Export full backup** button or `npm run db:export`. The SQL export is written to an ignored local backup file; store backups somewhere safe.

Do not set the Cloudflare API endpoint or enable cloud sync on GitHub Pages. `*.github.io` and `file:` sessions always remain local-only.
