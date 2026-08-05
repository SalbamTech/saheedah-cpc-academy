# Deployment

## Public GitHub Pages release

The production academy is deployed from the public `SalbamTech/saheedah-cpc-academy` repository. Saheedah opens one unguessable `?sync=` link without a username or password. Progress saves locally first, then syncs through the Sites API so the same record is available on any device.

Every push to `main` runs `.github/workflows/deploy-pages.yml`, validates the curriculum, builds the static site, and deploys `dist` to GitHub Pages.

```bash
pnpm install --frozen-lockfile
pnpm run validate:content
pnpm run typecheck
pnpm run test
pnpm run lint
pnpm run build:github
```

The static build uses hash-based client routing so every academy screen remains directly accessible on GitHub Pages without a server-side route or login.

## Sites / Cloudflare-compatible build

```bash
pnpm install --frozen-lockfile
pnpm run validate:content
pnpm run typecheck
pnpm run test
pnpm run build
```

The repository includes `.openai/hosting.json` with a D1 binding named `DB`. The Sites deployment serves `/api/sync/progress`, provisions the database, and applies the checked-in Drizzle migrations. The client sends the secret only in the authorization header; the database stores its SHA-256 hash. Set `NEXT_PUBLIC_SITE_URL` to the final HTTPS origin so social metadata resolves to an absolute `og.png` URL. Publish the generated Sites build through the Codex Sites hosting workflow.

## Local production preview

```bash
pnpm run build
pnpm run start
```

## Release checklist

- Reverify every current exam configuration field against its official URL.
- Run all CI gates and inspect desktop/mobile routes.
- Confirm the service-worker cache version changed when shell behavior changed.
- Confirm no uploads, downloads, source books, secret sync links, PHI, or learner progress are committed.
- Confirm the live sync API accepts the GitHub Pages origin and rejects requests without a valid bearer key.
- Confirm disclaimers, privacy, source registry, year filtering, and readiness language.
