import { readFileSync } from "node:fs";
const read = (name) =>
  JSON.parse(readFileSync(`src/content/generated/${name}.json`, "utf8"));
const lessons = read("lessons"),
  days = read("study-days"),
  cards = read("flashcards"),
  questions = read("questions"),
  glossary = read("glossary"),
  exercises = read("codebook-exercises"),
  assessments = read("weekly-assessments"),
  mocks = read("mock-pools"),
  fifty = read("fifty-question-exams"),
  quizzes = read("topic-quizzes");
const errors = [];
const requireCount = (name, value, min) => {
  if (value < min) errors.push(`${name}: ${value} is below ${min}`);
};
requireCount("lessons", lessons.length, 40);
requireCount("days", days.length, 30);
requireCount("flashcards", cards.length, 300);
requireCount("questions", questions.length, 1500);
requireCount("glossary", glossary.length, 250);
requireCount("exercises", exercises.length, 300);
requireCount("assessments", assessments.length, 4);
requireCount("mock pools", mocks.length, 5);
requireCount("50-question exams", fifty.length, 10);
requireCount("topic quizzes", quizzes.length, 25);
const ids = new Set();
const normalized = new Map();
const positions = [0, 0, 0, 0, 0];
let singleSelectCount = 0;
const domainCounts = {};
const difficultyCounts = {};
for (const q of questions) {
  if (ids.has(q.id)) errors.push(`duplicate id ${q.id}`);
  ids.add(q.id);
  const key = `${q.scenario} ${q.stem}`
    .toLowerCase()
    .replace(/\b\d+\b/g, "#")
    .replace(/[^a-z# ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (normalized.has(key))
    errors.push(`exact duplicate ${q.id} and ${normalized.get(key)}`);
  normalized.set(key, q.id);
  const correct = q.options.filter((o) => o.isCorrect);
  if (!q.multipleSelect && correct.length !== 1)
    errors.push(`${q.id}: single select has ${correct.length} correct answers`);
  if (
    q.correctAnswerIds.length !== correct.length ||
    !correct.every((o) => q.correctAnswerIds.includes(o.id))
  )
    errors.push(`${q.id}: correctAnswerIds mismatch`);
  if (!q.multipleSelect) {
    const pos = q.options.findIndex((o) => o.isCorrect);
    positions[pos]++;
    singleSelectCount++;
  }
  domainCounts[q.domain] = (domainCounts[q.domain] ?? 0) + 1;
  difficultyCounts[q.difficulty] = (difficultyCounts[q.difficulty] ?? 0) + 1;
  for (const field of [
    "beginnerExplanation",
    "detailedExplanation",
    "keyClue",
    "firstCodebook",
    "mainTerm",
    "nextVerificationStep",
    "commonTrap",
    "memoryTip",
    "relatedLesson",
    "codebookExercise",
    "domain",
    "subdomain",
    "format",
    "targetMisconception",
  ]) {
    if (!q[field]) errors.push(`${q.id}: missing ${field}`);
  }
  if (!q.sourceIds?.length) errors.push(`${q.id}: missing sources`);
  if (
    q.publicationStatus === "Published" &&
    (q.validationStatus !== "Validated" || !q.lastValidationDate)
  )
    errors.push(`${q.id}: published without validation`);
}
const beginner = (difficultyCounts[1] ?? 0) + (difficultyCounts[2] ?? 0),
  intermediate = difficultyCounts[3] ?? 0,
  advanced = (difficultyCounts[4] ?? 0) + (difficultyCounts[5] ?? 0);
requireCount("beginner questions", beginner, 500);
requireCount("intermediate questions", intermediate, 600);
requireCount("advanced questions", advanced, 400);
requireCount(
  "navigation questions",
  questions.filter((q) =>
    /main-term|checked next|codebook drill|timed lookup/i.test(q.format),
  ).length,
  300,
);
const spread =
  Math.max(...positions.slice(0, 4)) - Math.min(...positions.slice(0, 4));
if (spread > singleSelectCount * 0.04)
  errors.push(`answer position imbalance ${positions.join(",")}`);
for (const day of days) {
  for (const field of [
    "topic",
    "objectives",
    "lessonIds",
    "keyTerms",
    "relevantAnatomy",
    "realWorldExample",
    "documentationExample",
    "codebookExerciseIds",
    "flashcardIds",
    "questionIds",
    "timedQuestionId",
    "reviewQuestionIds",
    "estimatedMinutes",
    "optionalExtra",
    "priorMistakeReview",
    "summary",
    "nextDayPreview",
  ]) {
    if (
      day[field] === undefined ||
      day[field] === null ||
      (Array.isArray(day[field]) && !day[field].length)
    )
      errors.push(`day ${day.day}: missing ${field}`);
  }
}
const report = {
  counts: {
    lessons: lessons.length,
    days: days.length,
    flashcards: cards.length,
    questions: questions.length,
    beginner,
    intermediate,
    advanced,
    navigation: questions.filter((q) =>
      /main-term|checked next|codebook drill|timed lookup/i.test(q.format),
    ).length,
    glossary: glossary.length,
    exercises: exercises.length,
    assessments: assessments.length,
    mockPools: mocks.length,
    fiftyQuestionExams: fifty.length,
    topicQuizzes: quizzes.length,
  },
  domainCounts,
  difficultyCounts,
  correctAnswerPositions: positions.slice(0, 4),
  errors,
};
console.log(JSON.stringify(report, null, 2));
if (errors.length) process.exit(1);
