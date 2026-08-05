# CPC Academy implementation plan

## Product goal

Build a local-first, installable 30-day CPC examination-preparation academy for a complete beginner. The application teaches concepts and codebook navigation, measures knowledge and speed, repairs errors, and produces a readiness report without promising a passing result.

## Repository finding

The repository was empty except for Git metadata. It has been initialized with the Sites-compatible Next.js App Router / React / TypeScript / Tailwind foundation. There are no legacy product files to preserve.

## Architecture decision

- Next.js App Router UI with a shared responsive application shell and real routes.
- Strict TypeScript domain model plus Zod validation at content and import boundaries.
- Structured JSON content generated from reviewed concept catalogs, never embedded in UI components.
- Device-local progress via a versioned storage adapter using localStorage; the interface is ready for IndexedDB or a remote repository later.
- Static course content bundled for offline use; service worker caches the application shell and visited assets.
- No account, advertising, analytics, paid API, or sensitive-health-data collection.
- Cloudflare-compatible Sites output for hosted deployment; Vercel-compatible application code remains a documented alternative.

## Route structure

Public learner routes: `/`, `/welcome`, `/onboarding`, `/dashboard`, `/study-plan`, `/today`, `/lessons`, `/lessons/[slug]`, `/codebook-lab`, `/codebook-setup`, `/flashcards`, `/questions`, `/practice/guided`, `/practice/custom`, `/assessments`, `/mock-exams`, `/errors`, `/remediation`, `/analytics/progress`, `/analytics/readiness`, `/glossary`, `/search`, `/tools`, `/notes`, `/bookmarks`, `/final-seven-days`, `/final-48-hours`, `/readiness-report`, `/sources`, `/settings`, `/privacy`, and `/disclaimers`.

Administration routes: `/admin/uploads`, `/admin/questions`, `/admin/content`, and `/admin/coverage`.

## Content structure

- `src/content/exam-config/current-cpc-exam.json`: changeable official exam facts with field-level verification metadata.
- `src/content/sources/source-registry.json`: authority, currency, access, classification, and permitted-use metadata.
- `src/content/generated/`: lessons, plan days, flashcards, glossary, questions, codebook exercises, assessments, and mock-pool manifests.
- `src/content/catalogs/`: human-maintained concept seeds and learning objectives.
- `src/content/uploads/`: private processing reports and metadata only; uploaded book text is not republished.

## Data and storage strategy

`AcademyRepository` defines get, save, export, import, and reset operations. Version 1 stores learner profile, session progress, attempts, flashcard scheduling, errors, notes, bookmarks, settings, admin review decisions, and upload metadata under one namespaced localStorage document. Imports are schema-validated and migrated. A future Supabase/D1 adapter can implement the same interface without changing learner features.

## Testing strategy

- Unit tests for scoring, scheduling, study-plan recovery, readiness, remediation, validation, similarity checks, export/import, and current-year filtering.
- React Testing Library coverage for onboarding and critical accessible controls.
- Playwright flows for onboarding, lessons, drills, flashcards, quiz feedback, assessment, mock exam, persistence, import/export, mobile, keyboard navigation, recovery, final modes, upload processing, review, approval, and year filtering.
- Content audit command verifies required counts, schemas, answer balance, duplicate/similarity thresholds, domain coverage, publication state, and source links.
- Final gates: lint, typecheck, unit/integration tests, end-to-end smoke tests, production build, and responsive/accessibility review.

## Deployment strategy

Primary: Sites hosting using the repository's Cloudflare-compatible output. Secondary: Vercel with the same App Router surface. The app requires no runtime secrets or paid services. Local data remains on the learner's device unless she explicitly exports it.

## Phases

1. Foundation: plans, checklist, schemas, storage, config, sources, shell, tests.
2. Core learning: onboarding, dashboard, plan, daily flow, lessons, glossary, search.
3. Codebooks and flashcards: labs, setup, scheduling, personal cards.
4. Practice: validated bank, modes, explanations, error log, repair.
5. Assessment: weekly tests, mock exams, timers, analytics, readiness, final modes.
6. Supplemental materials: ingestion metadata, historical rules, review, coverage.
7. Population: all numerical content requirements and audit reports.
8. Quality and release: accessibility, tests, build, docs, social card, hosting.

## Genuine blockers

None. A system `npm` executable was unavailable, so the bundled workspace package runtime is used. Exact proprietary code descriptors are intentionally not reproduced; learners use their current official codebooks while the academy teaches navigation, rules, reasoning, and original scenarios.
