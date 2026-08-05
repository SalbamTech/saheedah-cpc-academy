export type Difficulty = 1 | 2 | 3 | 4 | 5;
export type ContentStatus = "Draft" | "AI generated" | "Needs source verification" | "Needs coding review" | "Approved" | "Published" | "Retired" | "Outdated" | "Rejected";

export interface UserProfile {
  preferredName: string;
  examDate: string;
  studyStartDate: string;
  experience: "none" | "some" | "working";
  healthcareExperience: "none" | "some" | "extensive";
  weekdayMinutes: number;
  weekendMinutes: number;
  preferredStudyDays: number[];
  lightReviewDay: number;
  scheduleNotes: string;
  books: { icd10: { owned: boolean; year: number }; cpt: { owned: boolean; year: number }; hcpcs: { owned: boolean; year: number } };
  lessonLength: "short" | "standard" | "deep";
  strongestSubjects: string[];
  weakestSubjects: string[];
  previousScore?: number;
  studyStyle: "read" | "practice" | "mixed";
  pacing: "lighter" | "standard" | "intensive";
}

export interface Lesson {
  id: string;
  slug: string;
  title: string;
  subject: string;
  domain: string;
  difficulty: Difficulty;
  durationMinutes: number;
  codebookRequired: string;
  codeYear: number | "evergreen";
  objectives: string[];
  explainLikeNew: string;
  whyItMatters: string;
  keyTerms: string[];
  plainEnglish: string[];
  technicalExplanation: string;
  analogy: string;
  realWorldExample: string;
  medicalExample: string;
  documentationExample: string;
  relevantAnatomy: string;
  codebookExercise: string;
  workedExample: string[];
  commonMistakes: string[];
  examClue: string;
  memoryTrick: string;
  knowledgeCheck: string;
  flashcardIds: string[];
  questionIds: string[];
  timedApplication: string;
  summary: string;
  rememberTomorrow: string;
  recommendedReviewDays: number;
  relatedLessons: string[];
  relatedGlossaryTerms: string[];
  sourceIds: string[];
  codeYearStatus: "Current" | "Evergreen" | "Historical";
  essential: boolean;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  topic: string;
  category: string;
  difficulty: Difficulty;
  sourceIds: string[];
  relatedLesson: string;
}

export interface AnswerOption { id: string; text: string; isCorrect: boolean; explanation: string; misconception: string; }

export interface Question {
  id: string;
  scenario: string;
  stem: string;
  options: AnswerOption[];
  correctAnswerIds: string[];
  multipleSelect: boolean;
  beginnerExplanation: string;
  detailedExplanation: string;
  reasoningSteps: string[];
  keyClue: string;
  firstCodebook: string;
  mainTerm: string;
  nextVerificationStep: string;
  notesToCheck: string[];
  commonTrap: string;
  memoryTip: string;
  relatedLesson: string;
  relatedFlashcards: string[];
  codebookExercise: string;
  domain: string;
  subdomain: string;
  difficulty: Difficulty;
  format: string;
  estimatedSeconds: number;
  codebookRequired: string;
  codeYear: number | "evergreen";
  sourceIds: string[];
  validationStatus: "Validated" | "Needs review";
  lastValidationDate: string;
  publicationStatus: ContentStatus;
  targetMisconception: string;
}

export interface StudyDay {
  day: number;
  phase: string;
  topic: string;
  lessonIds: string[];
  objectives: string[];
  keyTerms: string[];
  relevantAnatomy: string;
  realWorldExample: string;
  documentationExample: string;
  codebookExerciseIds: string[];
  flashcardIds: string[];
  questionIds: string[];
  timedQuestionId: string;
  reviewQuestionIds: string[];
  estimatedMinutes: number;
  optionalExtra: string;
  priorMistakeReview: string;
  summary: string;
  nextDayPreview: string;
  essential: boolean;
}

export interface CodebookExercise { id: string; book: string; topic: string; prompt: string; steps: string[]; answer: string; estimatedSeconds: number; sourceIds: string[]; }
export interface GlossaryTerm { id: string; term: string; pronunciation?: string; plainDefinition: string; technicalDefinition: string; example: string; bodySystem: string; relatedLessons: string[]; relatedFlashcards: string[]; relatedQuestions: string[]; }
export interface ErrorLogEntry { id: string; questionId: string; date: string; topic: string; learnerAnswer: string[]; correctAnswer: string[]; explanation: string; reason: string; category: string; notes: string; reviewDate: string; retestResult?: boolean; corrected: boolean; }
export interface FlashcardReview { cardId: string; intervalDays: number; ease: number; repetitions: number; dueDate: string; lastRating: "known" | "unsure" | "difficult"; }
export interface Attempt { id: string; type: string; questionIds: string[]; answers: Record<string, string[]>; correct: number; total: number; startedAt: string; completedAt: string; seconds: number; domainScores: Record<string, number>; }
export interface AcademyState {
  version: 1;
  profile?: UserProfile;
  completedLessons: string[];
  completedDays: number[];
  studyMinutes: number;
  attempts: Attempt[];
  flashcardReviews: Record<string, FlashcardReview>;
  errors: ErrorLogEntry[];
  bookmarks: string[];
  notes: Record<string, string>;
  confidence: number;
  lastStudyDate?: string;
  checkIns: Array<{ date: string; lessonComplete: boolean; usedCodebooks: boolean; confidence: number; confused: string; minutes: number; missedReason: string; adjustTomorrow: boolean }>;
  settings: { theme: "light" | "dark" | "system"; textScale: number; reducedMotion: boolean; notifications: boolean };
  admin: { questionReviews: Record<string, ContentStatus>; uploadReports: UploadedMaterial[]; learnerReports: Array<{ questionId: string; type: string; note: string; date: string }> };
}
export interface UploadedMaterial { id: string; filename: string; fileType: string; uploadDate: string; authorPublisher: string; publicationYear?: number; codeYear?: number; classification: string; status: string; topics: string[]; warnings: string[]; processingReport: string; }

