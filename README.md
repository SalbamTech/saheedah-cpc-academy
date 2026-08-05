# Saheedah Mustapha’s CPC Academy

Saheedah Mustapha’s CPC Academy is a public, no-login 30-day study system for beginners preparing for the Certified Professional Coder (CPC) examination. It combines plain-language lessons, codebook-navigation drills, spaced flashcards, original practice questions, timed assessments, error repair, and evidence-based readiness guidance.

The public learning interface is hosted by GitHub Pages, with a small managed cloud sync service for progress. The learner does not need a GitHub account, and the computer used to build the project does not need to remain online.

It is an independent educational resource. It is not affiliated with or endorsed by AAPC, does not reproduce proprietary CPT descriptors or official exam questions, does not replace current official codebooks, and does not guarantee a passing result.

## Included

- 30 adaptive study days and 48 substantial lessons
- 1,584 validated original practice records across five difficulty levels
- 384 spaced-repetition flashcards, 336 codebook drills, and 288 glossary terms
- Four cumulative assessments, five 100-question mock pools, ten 50-question exams, and 25 topic quizzes
- Guided and timed practice, flags, answer elimination, complete option feedback, error logging, remediation, and readiness gates
- Local-first persistence, private-link cross-device sync, JSON export/import, reset controls, offline shell, responsive UI, print modes, and no tracking
- Administrator source registry, upload reports, question review, coverage matrix, and question-generation CLI

## Start locally

Requirements: Node.js 22.13+ and pnpm.

```bash
pnpm install
pnpm run dev
```

Open `http://localhost:3000`. Learner progress is stored locally under the namespaced `cpc-academy:v1` record. When a valid `?sync=` link is used, the app also syncs that state to the managed progress service.

## Quality commands

```bash
pnpm run validate:content
pnpm run typecheck
pnpm run test
pnpm run lint
pnpm run build
pnpm run build:github
pnpm run test:e2e
```

Generate an unpublished draft batch:

```bash
pnpm run generate:questions -- --domain "Modifiers" --subdomain "Modifier 25" --count 12 --difficulty 4 --code-year 2026 --format "codebook drill" --source-ids "cms-ncci-2026,aapc-cpc-exam-2026" --target-misconception "Separately identifiable E/M" --codebook-requirement "CPT"
```

Generated drafts never publish automatically. See [question authoring](docs/QUESTION_AUTHORING.md) and [source-content use](docs/SOURCE_CONTENT_USE.md).

## Architecture

The app uses React, strict TypeScript, Zod, and a replaceable repository boundary. Course records are structured JSON; learner state is local-first and merges with a token-protected D1 record when the secret link is present. A dedicated Vite build produces the static GitHub Pages interface, while the Sites deployment serves only the sync API. No learner account, advertising, or analytics service is required.

Key references:

- [Architecture](docs/ARCHITECTURE.md)
- [Learner guide](docs/LEARNER_GUIDE.md)
- [Administrator guide](docs/ADMIN_GUIDE.md)
- [Content authoring](docs/CONTENT_AUTHORING.md)
- [Uploaded-material handling](docs/UPLOADED_MATERIAL_HANDLING.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Requirements audit](docs/REQUIREMENTS_CHECKLIST.md)
- [Final implementation report](docs/FINAL_IMPLEMENTATION_REPORT.md)

## Current-year responsibility

Changeable exam facts live in `src/content/exam-config/current-cpc-exam.json`, with a source URL, effective year, verification date, review date, and notes for every field. Verify these records against the official AAPC site before each release. Historical uploaded books are supplemental concept maps only and never override current official guidance.

## License and trademarks

Application code is provided under the [MIT License](LICENSE). Generated educational content remains subject to the source-use and trademark notices in [SOURCE_CONTENT_USE.md](docs/SOURCE_CONTENT_USE.md). AAPC and CPC are trademarks of AAPC. CPT is a registered trademark of the American Medical Association.
