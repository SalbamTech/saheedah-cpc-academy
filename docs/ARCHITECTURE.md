# CPC Academy architecture

## Layers

1. **Content layer** - versioned JSON records for official exam configuration, sources, curriculum, questions, flashcards, glossary, exercises, and assessments.
2. **Domain layer** - strict types, Zod schemas, scoring, spaced repetition, plan generation, recovery, mastery, readiness, validation, duplicate detection, and remediation.
3. **Persistence layer** - `AcademyRepository` with localStorage now and replaceable database adapters later.
4. **Application layer** - route-aware learning flows, timers, content review, upload reports, and progress actions.
5. **Presentation layer** - accessible React components, responsive shell, theme and text controls, reduced motion, and print styles.

## Data ownership

Course content is bundled and read-only. Learner progress and administrator review decisions are device-local. Upload processing records metadata and derived topic/objective summaries; source files remain private and no source text is automatically published.

## Offline boundary

The service worker caches the shell and successfully requested same-origin assets. Progress writes directly to local storage. File upload analysis uses browser APIs for metadata and text-based formats; complex OCR/archive extraction is represented by an adapter and review queue so a future trusted local or server processor can be attached safely.

## Security and privacy

No authentication is required for the first learner version. No ads, analytics, external trackers, or medical-data entry. Imports are parsed and schema-validated; uploads are never executed. Content rendered from learner text uses React escaping.

## Current-year policy

Exam facts are read only from the exam configuration. Each mutable fact records value, effective year, verified date, official source, URL, last review, and notes. Question and lesson selectors exclude non-current, unapproved, retired, and outdated items from current-year assessments.
