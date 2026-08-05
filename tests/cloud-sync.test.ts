import { describe, expect, it } from "vitest";
import { mergeAcademyStates } from "@/src/lib/cloud-sync";
import { EMPTY_STATE } from "@/src/lib/storage";
import type { AcademyState } from "@/src/lib/types";

function state(overrides: Partial<AcademyState>): AcademyState {
  return { ...structuredClone(EMPTY_STATE), ...overrides };
}

describe("cloud progress merging", () => {
  it("keeps completed work from both devices", () => {
    const remote = state({
      completedDays: [1, 2],
      completedLessons: ["lesson-1"],
      studyMinutes: 120,
      bookmarks: ["lesson-1"],
    });
    const local = state({
      completedDays: [2, 3],
      completedLessons: ["lesson-2"],
      studyMinutes: 90,
      bookmarks: ["lesson-2"],
    });

    const merged = mergeAcademyStates(local, remote);

    expect(merged.completedDays).toEqual([1, 2, 3]);
    expect(merged.completedLessons).toEqual(["lesson-1", "lesson-2"]);
    expect(merged.studyMinutes).toBe(120);
    expect(merged.bookmarks).toEqual(["lesson-1", "lesson-2"]);
  });

  it("preserves the strongest flashcard review", () => {
    const remote = state({
      flashcardReviews: {
        card: {
          cardId: "card",
          intervalDays: 5,
          ease: 2.6,
          repetitions: 3,
          dueDate: "2026-08-10",
          lastRating: "known",
        },
      },
    });
    const local = state({
      flashcardReviews: {
        card: {
          cardId: "card",
          intervalDays: 1,
          ease: 2.2,
          repetitions: 1,
          dueDate: "2026-08-06",
          lastRating: "unsure",
        },
      },
    });

    expect(
      mergeAcademyStates(local, remote).flashcardReviews.card.repetitions,
    ).toBe(3);
  });
});
