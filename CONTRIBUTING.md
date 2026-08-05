# Contributing

Use a focused branch, keep learner and source files private, and do not add copyrighted textbook pages, official exam questions, proprietary code descriptors, patient information, secrets, or analytics trackers.

1. Install with `pnpm install`.
2. Change structured records or generators rather than embedding curriculum in UI components.
3. Give every mutable fact a source, year, verification status, and review date.
4. Keep generated questions in Draft/Needs Review until source, coding, editorial, similarity, answer-balance, and current-year review pass.
5. Run `pnpm run validate:content`, `pnpm run typecheck`, `pnpm run test`, `pnpm run lint`, and `pnpm run build`.
6. Add tests for scoring, persistence, scheduling, or route behavior you change.

Review [CONTENT_AUTHORING.md](docs/CONTENT_AUTHORING.md), [QUESTION_AUTHORING.md](docs/QUESTION_AUTHORING.md), and [SOURCE_CONTENT_USE.md](docs/SOURCE_CONTENT_USE.md) before contributing educational content.
