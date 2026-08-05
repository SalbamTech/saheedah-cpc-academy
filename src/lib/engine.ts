import type {
  AcademyState,
  Attempt,
  ErrorLogEntry,
  FlashcardReview,
  Question,
  StudyDay,
  UserProfile,
} from "./types";

export function scoreAnswer(question: Question, selected: string[]) {
  const expected = [...question.correctAnswerIds].sort();
  const actual = [...selected].sort();
  return (
    expected.length === actual.length &&
    expected.every((id, index) => id === actual[index])
  );
}
export function scheduleFlashcard(
  previous: FlashcardReview | undefined,
  rating: "known" | "unsure" | "difficult",
  today = new Date(),
) {
  const base = previous ?? {
    cardId: "",
    intervalDays: 0,
    ease: 2.5,
    repetitions: 0,
    dueDate: today.toISOString().slice(0, 10),
    lastRating: rating,
  };
  const repetitions =
    rating === "known"
      ? base.repetitions + 1
      : rating === "unsure"
        ? Math.max(1, base.repetitions)
        : 0;
  const ease = Math.max(
    1.3,
    base.ease + (rating === "known" ? 0.1 : rating === "unsure" ? -0.1 : -0.25),
  );
  const intervalDays =
    rating === "difficult"
      ? 1
      : repetitions <= 1
        ? rating === "known"
          ? 2
          : 1
        : Math.max(2, Math.round(Math.max(1, base.intervalDays) * ease));
  const due = new Date(today);
  due.setDate(due.getDate() + intervalDays);
  return {
    ...base,
    intervalDays,
    ease,
    repetitions,
    dueDate: due.toISOString().slice(0, 10),
    lastRating: rating,
  } as FlashcardReview;
}
export function generatePersonalizedPlan(
  days: StudyDay[],
  profile: UserProfile,
) {
  const pace =
    profile.pacing === "intensive"
      ? 1.15
      : profile.pacing === "lighter"
        ? 0.78
        : 1;
  return days.map((day) => ({
    ...day,
    estimatedMinutes: Math.max(45, Math.round(day.estimatedMinutes * pace)),
    priority: day.essential ? "essential" : "standard",
  }));
}
export function recoverMissedDays(
  days: StudyDay[],
  completedDays: number[],
  currentDay: number,
  availableMinutes: number,
) {
  const overdue = days.filter(
    (d) => d.day < currentDay && !completedDays.includes(d.day),
  );
  const essential = overdue.filter((d) => d.essential);
  const optionalMinutesRemoved = overdue
    .filter((d) => !d.essential)
    .reduce((sum, d) => sum + Math.round(d.estimatedMinutes * 0.35), 0);
  const protectedDays = days
    .filter((d) => /assessment|mock/i.test(d.topic))
    .map((d) => d.day);
  return {
    overdueDays: overdue.map((d) => d.day),
    carryForwardLessonIds: essential.flatMap((d) => d.lessonIds),
    minutesToday: Math.min(
      Math.max(availableMinutes, 60),
      availableMinutes + Math.min(60, optionalMinutesRemoved),
    ),
    protectedDays,
    message: overdue.length
      ? `Your plan carries ${essential.length} essential block${essential.length === 1 ? "" : "s"} forward and trims optional practice.`
      : "You are on schedule.",
  };
}
export function domainAccuracy(attempts: Attempt[]) {
  const totals: Record<string, { sum: number; n: number }> = {};
  attempts.forEach((a) =>
    Object.entries(a.domainScores).forEach(([d, score]) => {
      totals[d] ??= { sum: 0, n: 0 };
      totals[d].sum += score;
      totals[d].n++;
    }),
  );
  return Object.fromEntries(
    Object.entries(totals).map(([d, v]) => [d, Math.round(v.sum / v.n)]),
  );
}
export function calculateReadiness(
  state: AcademyState,
  essentialLessonCount = 36,
) {
  const latestMocks = state.attempts
    .filter((a) => a.type.includes("mock"))
    .slice(-3);
  const assessment = state.attempts.filter((a) =>
    a.type.includes("assessment"),
  );
  const mockAverage = latestMocks.length
    ? latestMocks.reduce((s, a) => s + (a.correct / a.total) * 100, 0) /
      latestMocks.length
    : 0;
  const assessmentAverage = assessment.length
    ? assessment.reduce((s, a) => s + (a.correct / a.total) * 100, 0) /
      assessment.length
    : 0;
  const lessonRate = Math.min(
    1,
    state.completedLessons.length / essentialLessonCount,
  );
  const cardMastery = Object.values(state.flashcardReviews).length
    ? Object.values(state.flashcardReviews).filter((r) => r.repetitions >= 3)
        .length / Object.values(state.flashcardReviews).length
    : 0;
  const correctedRate = state.errors.length
    ? state.errors.filter((e) => e.corrected).length / state.errors.length
    : 0;
  const score = Math.round(
    lessonRate * 20 +
      cardMastery * 15 +
      Math.min(100, assessmentAverage) * 0.2 +
      Math.min(100, mockAverage) * 0.35 +
      correctedRate * 10,
  );
  const level =
    score >= 88 && mockAverage >= 80
      ? "Strong practice readiness"
      : score >= 74 && mockAverage >= 70
        ? "Exam-ready practice range"
        : score >= 58
          ? "Approaching readiness"
          : score >= 35
            ? "Developing"
            : "Not yet ready";
  return {
    score,
    level,
    mockAverage: Math.round(mockAverage),
    assessmentAverage: Math.round(assessmentAverage),
    gates: {
      essentialLessons: state.completedLessons.length >= essentialLessonCount,
      flashcardMastery: cardMastery >= 0.7,
      assessmentScores: assessmentAverage >= 70,
      mockPerformance: mockAverage >= 70,
      errorRepair: correctedRate >= 0.65,
      fullTimedMock: latestMocks.some(
        (a) => a.total >= 100 && a.seconds <= 14400,
      ),
    },
    disclaimer: "Practice readiness does not guarantee a passing result.",
  };
}
export function remediationFor(category: string, domain: string) {
  const table: Record<string, string[]> = {
    "Failed to verify in main section": [
      "Index-to-main-section lesson",
      "5 guided lookup exercises",
      "10 fresh verification questions",
      "Relevant flashcards",
      "Retest tomorrow",
    ],
    "Modifier error": [
      "Modifier comparison lesson",
      "Decision tree",
      "6 guided scenarios",
      "Spaced review",
      "Retest tomorrow",
    ],
    "Anatomy confusion": [
      "Visual anatomy refresher",
      "Labeling activity",
      "Anatomy-to-procedure match",
      "4 new scenarios",
    ],
    "Time-pressure error": [
      "Timed lookup drill",
      "Codebook organization practice",
      "Answer-elimination drill",
      "Seconds-per-question review",
    ],
    "Misread the question": [
      "Question-deconstruction lesson",
      "Keyword highlighting",
      "Documentation-clue drill",
      "Short timed reading",
    ],
  };
  return {
    domain,
    assignments: table[category] ?? [
      `Review the ${domain} plain-English lesson`,
      "Complete 5 guided examples",
      "Retry with fresh questions tomorrow",
    ],
  };
}
export function makeErrorEntry(
  question: Question,
  selected: string[],
  category: string,
): ErrorLogEntry {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return {
    id: `err-${Date.now()}-${question.id}`,
    questionId: question.id,
    date: new Date().toISOString(),
    topic: question.domain,
    learnerAnswer: selected,
    correctAnswer: question.correctAnswerIds,
    explanation: question.beginnerExplanation,
    reason: category,
    category,
    notes: "",
    reviewDate: tomorrow.toISOString().slice(0, 10),
    corrected: false,
  };
}
export function selectDailyQuestions(
  questions: Question[],
  weakDomains: string[],
  dueDomains: string[],
  currentDomains: string[],
  count = 20,
) {
  const buckets = [
    { pct: 0.4, list: questions.filter((q) => weakDomains.includes(q.domain)) },
    { pct: 0.25, list: questions.filter((q) => dueDomains.includes(q.domain)) },
    {
      pct: 0.2,
      list: questions.filter((q) => currentDomains.includes(q.domain)),
    },
    {
      pct: 0.1,
      list: questions.filter((q) => !weakDomains.includes(q.domain)),
    },
    { pct: 0.05, list: questions.filter((q) => q.difficulty >= 4) },
  ];
  const chosen: Question[] = [];
  buckets.forEach(({ pct, list }) => {
    const target = Math.round(count * pct);
    list.forEach((q) => {
      if (
        chosen.length < count &&
        chosen.filter((x) => list.includes(x)).length < target &&
        !chosen.some((x) => x.id === q.id)
      )
        chosen.push(q);
    });
  });
  questions.forEach((q) => {
    if (chosen.length < count && !chosen.some((x) => x.id === q.id))
      chosen.push(q);
  });
  return chosen.slice(0, count);
}
export function normalizedText(value: string) {
  return value
    .toLowerCase()
    .replace(/\b\d+\b/g, "#")
    .replace(/[^a-z# ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function similarity(a: string, b: string) {
  const aa = new Set(normalizedText(a).split(" "));
  const bb = new Set(normalizedText(b).split(" "));
  const intersection = [...aa].filter((x) => bb.has(x)).length;
  const union = new Set([...aa, ...bb]).size;
  return union ? intersection / union : 1;
}
export function detectQuestionIssues(questions: Question[]) {
  const exact = new Map<string, string>();
  const flags: Array<{ id: string; issue: string; related?: string }> = [];
  const correctPositions = [0, 0, 0, 0, 0];
  questions.forEach((q, i) => {
    const normalized = normalizedText(`${q.scenario} ${q.stem}`);
    if (exact.has(normalized))
      flags.push({
        id: q.id,
        issue: "Exact duplicate",
        related: exact.get(normalized),
      });
    else exact.set(normalized, q.id);
    const pos = q.options.findIndex((o) => o.isCorrect);
    if (pos >= 0) correctPositions[pos]++;
    const previous = questions.slice(Math.max(0, i - 40), i);
    previous.forEach((p) => {
      if (
        similarity(`${q.scenario} ${q.stem}`, `${p.scenario} ${p.stem}`) > 0.92
      )
        flags.push({ id: q.id, issue: "Near-duplicate", related: p.id });
    });
    if (
      q.options.some(
        (o) =>
          o.isCorrect &&
          o.text.length === Math.max(...q.options.map((x) => x.text.length)),
      )
    )
      flags.push({ id: q.id, issue: "Correct answer is longest" });
  });
  return { flags, correctPositions };
}
