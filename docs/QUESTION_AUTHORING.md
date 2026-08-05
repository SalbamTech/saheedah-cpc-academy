# Question authoring and validation

Use `pnpm run generate:questions -- --help` for the draft CLI. Required dimensions are domain, subdomain, count, difficulty, code year, format, source IDs, target misconception, and codebook requirement. Output is a draft file; generation never publishes.

## Sixteen-stage review

1. Required-field and schema validation.
2. Source ID and permitted-use validation.
3. Current code-year and official-rule verification.
4. Originality and protected-text review.
5. Exact normalized-stem duplicate rejection.
6. Near-duplicate similarity review.
7. Single/multiple-answer key consistency.
8. Coding logic and documentation-support review.
9. Main-term and main-section navigation review.
10. Instructional-note, specificity, and modifier review.
11. Distractor plausibility and misconception mapping.
12. Option-length, clueing, and answer-position bias review.
13. Beginner and detailed explanation review for every option.
14. Difficulty, format, response-time, domain, and coverage review.
15. Editorial, accessibility, and plain-language review.
16. Final approval, validation date, publication state, and release audit.

After learner use, review difficulty, discrimination proxy, average response time, option-selection rate, skip rate, report rate, and repeat-miss rate. The current local product records attempts and learner reports; production population statistics require an explicit privacy-preserving aggregation adapter.
