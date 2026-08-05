# Deployment

## Public GitHub Pages release

The production academy is deployed from the public `SalbamTech/saheedah-cpc-academy` repository. Visitors open the site directly without authentication. All progress is saved in the visitor’s browser and can be exported from Settings.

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

The repository includes `.openai/hosting.json` and requires no D1, R2, runtime secret, account, or paid service. Set `NEXT_PUBLIC_SITE_URL` to the final HTTPS origin so social metadata resolves to an absolute `og.png` URL. Publish the generated Sites build through the Codex Sites hosting workflow.

## Local production preview

```bash
pnpm run build
pnpm run start
```

## Release checklist

- Reverify every current exam configuration field against its official URL.
- Run all CI gates and inspect desktop/mobile routes.
- Confirm the service-worker cache version changed when shell behavior changed.
- Confirm no uploads, downloads, source books, secrets, PHI, or local progress are committed.
- Confirm disclaimers, privacy, source registry, year filtering, and readiness language.
