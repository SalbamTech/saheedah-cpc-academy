"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlarmClock,
  BarChart3,
  BookMarked,
  BookOpen,
  Bookmark,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Cloud,
  CloudOff,
  Copy,
  Download,
  FileCheck2,
  FileUp,
  Flame,
  GraduationCap,
  HelpCircle,
  Home,
  Library,
  Menu,
  Moon,
  NotebookPen,
  RefreshCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  TimerReset,
  Upload,
  X,
} from "lucide-react";
import examConfig from "@/src/content/exam-config/current-cpc-exam.json";
import sourceRegistry from "@/src/content/sources/source-registry.json";
import lessonsData from "@/src/content/generated/lessons.json";
import studyDaysData from "@/src/content/generated/study-days.json";
import flashcardsData from "@/src/content/generated/flashcards.json";
import questionsData from "@/src/content/generated/questions.json";
import glossaryData from "@/src/content/generated/glossary.json";
import exercisesData from "@/src/content/generated/codebook-exercises.json";
import assessmentsData from "@/src/content/generated/weekly-assessments.json";
import mockPoolsData from "@/src/content/generated/mock-pools.json";
import fiftyExamsData from "@/src/content/generated/fifty-question-exams.json";
import topicQuizzesData from "@/src/content/generated/topic-quizzes.json";
import {
  calculateReadiness,
  generatePersonalizedPlan,
  makeErrorEntry,
  recoverMissedDays,
  remediationFor,
  scheduleFlashcard,
  scoreAnswer,
} from "@/src/lib/engine";
import { EMPTY_STATE, LocalAcademyRepository } from "@/src/lib/storage";
import {
  buildSecretSyncLink,
  loadCloudProgress,
  mergeAcademyStates,
  resolveSyncToken,
  saveCloudProgress,
  type SyncStatus,
} from "@/src/lib/cloud-sync";
import type {
  AcademyState,
  Attempt,
  CodebookExercise,
  Flashcard,
  GlossaryTerm,
  Lesson,
  Question,
  StudyDay,
  UploadedMaterial,
  UserProfile,
} from "@/src/lib/types";

const lessons = lessonsData as Lesson[];
const studyDays = studyDaysData as StudyDay[];
const flashcards = flashcardsData as Flashcard[];
const questions = questionsData as Question[];
const glossary = glossaryData as GlossaryTerm[];
const exercises = exercisesData as CodebookExercise[];
const assessments = assessmentsData as Array<{
  id: string;
  title: string;
  questionIds: string[];
  timeMinutes: number;
  domains: string[];
}>;
const mockPools = mockPoolsData as Array<{
  id: string;
  title: string;
  questionIds: string[];
  timeMinutes: number;
  currentYear: number;
}>;
const fiftyExams = fiftyExamsData as Array<{
  id: string;
  title: string;
  questionIds: string[];
  timeMinutes: number;
}>;
const topicQuizzes = topicQuizzesData as Array<{
  id: string;
  title: string;
  questionIds: string[];
  timeMinutes: number;
}>;
const repository = new LocalAcademyRepository();

function Link({
  href,
  children,
  onClick,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const isInternalRoute = href.startsWith("/");
  const isPageAnchor = href.startsWith("#");

  return (
    <a
      href={isInternalRoute ? `#${href}` : href}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !isPageAnchor) return;
        event.preventDefault();
        document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
      }}
      {...props}
    >
      {children}
    </a>
  );
}

const notices = [
  "CPC Academy is an independent study resource.",
  "CPC Academy is not affiliated with or endorsed by AAPC.",
  "Learners must verify current examination policies directly with AAPC.",
  "The platform does not replace current official codebooks.",
  "Practice questions are educational CPC-style questions.",
  "Readiness results do not guarantee passing.",
];
const navGroups = [
  {
    label: "Study",
    items: [
      ["/dashboard", "Dashboard", Home],
      ["/today", "Today", Sparkles],
      ["/study-plan", "30-day plan", CalendarDays],
      ["/lessons", "Lessons", Library],
      ["/codebook-lab", "Codebook lab", BookOpen],
      ["/flashcards", "Flashcards", RefreshCcw],
    ],
  },
  {
    label: "Practice",
    items: [
      ["/questions", "Question bank", HelpCircle],
      ["/practice/guided", "Guided practice", Target],
      ["/practice/custom", "Custom quiz", ClipboardCheck],
      ["/assessments", "Assessments", FileCheck2],
      ["/mock-exams", "Mock exams", AlarmClock],
      ["/errors", "Error log", Activity],
    ],
  },
  {
    label: "Review",
    items: [
      ["/remediation", "Weak-area repair", ShieldCheck],
      ["/analytics/progress", "Progress", BarChart3],
      ["/analytics/readiness", "Readiness", GraduationCap],
      ["/glossary", "Glossary", BookMarked],
      ["/search", "Search", Search],
      ["/tools", "Study tools", Clock3],
    ],
  },
  {
    label: "Personal",
    items: [
      ["/notes", "Notes", NotebookPen],
      ["/bookmarks", "Bookmarks", Bookmark],
      ["/sources", "Sources", Library],
      ["/settings", "Settings", Settings],
    ],
  },
] as const;

function useAcademyState() {
  const [state, setState] = useState<AcademyState>(EMPTY_STATE);
  const [loaded, setLoaded] = useState(false);
  const [syncToken, setSyncToken] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    enabled: false,
    phase: "local",
    message: "Progress saved on this device",
  });
  const stateRef = useRef<AcademyState>(EMPTY_STATE);
  const tokenRef = useRef<string | null>(null);
  const revisionRef = useRef(0);
  const saveTimerRef = useRef<number | null>(null);

  const persistToCloud = useCallback(async (candidate: AcademyState) => {
    const token = tokenRef.current;
    if (!token) return;
    setSyncStatus((previous) => ({
      ...previous,
      enabled: true,
      phase: "saving",
      message: "Saving to Saheedah’s cloud…",
    }));
    try {
      let next = candidate;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const result = await saveCloudProgress(
          token,
          next,
          revisionRef.current,
        );
        if (result.saved) {
          revisionRef.current = result.revision;
          setSyncStatus({
            enabled: true,
            phase: "synced",
            lastSyncedAt: result.updatedAt,
            message: "Cloud progress saved",
          });
          return;
        }
        if (!result.conflictState) throw new Error("Cloud sync conflict");
        revisionRef.current = result.revision;
        next = mergeAcademyStates(next, result.conflictState);
        stateRef.current = next;
        repository.save(next);
        setState(next);
      }
      throw new Error("Cloud sync retry limit reached");
    } catch {
      setSyncStatus((previous) => ({
        ...previous,
        enabled: true,
        phase: navigator.onLine ? "error" : "offline",
        message: navigator.onLine
          ? "Cloud sync will retry"
          : "Offline — progress is safe on this device",
      }));
    }
  }, []);

  const scheduleCloudSave = useCallback(
    (next: AcademyState) => {
      if (!tokenRef.current) return;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      setSyncStatus((previous) => ({
        ...previous,
        enabled: true,
        phase: "saving",
        message: "Saving to Saheedah’s cloud…",
      }));
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void persistToCloud(next);
      }, 700);
    },
    [persistToCloud],
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const local = repository.load();
      stateRef.current = local;
      setState(local);
      const token = resolveSyncToken();
      tokenRef.current = token;
      setSyncToken(token);
      if (!token) {
        setLoaded(true);
        return;
      }

      setSyncStatus({
        enabled: true,
        phase: "connecting",
        message: "Loading Saheedah’s cloud progress…",
      });
      void (async () => {
        try {
          const remote = await loadCloudProgress(token);
          revisionRef.current = remote.revision;
          const merged = remote.state
            ? mergeAcademyStates(local, remote.state)
            : local;
          stateRef.current = merged;
          repository.save(merged);
          setState(merged);
          if (
            !remote.state ||
            JSON.stringify(merged) !== JSON.stringify(remote.state)
          )
            await persistToCloud(merged);
          else
            setSyncStatus({
              enabled: true,
              phase: "synced",
              lastSyncedAt: remote.updatedAt,
              message: "Cloud progress loaded",
            });
        } catch {
          setSyncStatus({
            enabled: true,
            phase: navigator.onLine ? "error" : "offline",
            message: navigator.onLine
              ? "Cloud sync will retry"
              : "Offline — progress is safe on this device",
          });
        } finally {
          setLoaded(true);
        }
      })();
    });
    return () => {
      cancelAnimationFrame(frame);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [persistToCloud]);

  useEffect(() => {
    const retry = () => {
      if (tokenRef.current) void persistToCloud(stateRef.current);
    };
    const flushWhenHidden = () => {
      if (document.visibilityState === "hidden" && tokenRef.current)
        void persistToCloud(stateRef.current);
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", flushWhenHidden);
    };
  }, [persistToCloud]);

  const update = (fn: (prev: AcademyState) => AcademyState) =>
    setState((prev) => {
      const next = fn(prev);
      stateRef.current = next;
      repository.save(next);
      scheduleCloudSave(next);
      return next;
    });
  return { state, update, loaded, syncStatus, syncToken };
}

function Header({
  state,
  syncStatus,
  onMenu,
}: {
  state: AcademyState;
  syncStatus: SyncStatus;
  onMenu: () => void;
}) {
  const name = state.profile?.preferredName ?? "Saheedah";
  return (
    <header className="topbar">
      <button
        className="icon-button mobile-menu"
        onClick={onMenu}
        aria-label="Open navigation"
      >
        <Menu size={22} />
      </button>
      <Link className="brand" href="/welcome">
        <span className="brand-mark">C</span>
        <span>
          <strong>CPC Academy</strong>
          <small>Saheedah Mustapha · 30-day exam preparation</small>
        </span>
      </Link>
      <Link className="global-search" href="/search">
        <Search size={18} />
        <span>Search lessons, terms, and questions</span>
        <kbd>⌘ K</kbd>
      </Link>
      <div className="top-actions">
        <span
          className={`sync-pill ${syncStatus.phase}`}
          aria-live="polite"
          title={syncStatus.message}
        >
          {syncStatus.phase === "offline" || syncStatus.phase === "error" ? (
            <CloudOff />
          ) : (
            <Cloud />
          )}
          <span>{syncStatus.message}</span>
        </span>
        <span className="verified">
          Exam facts verified {examConfig.lastVerified}
        </span>
        <span className="avatar" aria-label={`Profile for ${name}`}>
          {name.slice(0, 1).toUpperCase()}
        </span>
      </div>
    </header>
  );
}
function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <>
      <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Primary">
        <button
          className="icon-button close-menu"
          onClick={onClose}
          aria-label="Close navigation"
        >
          <X size={20} />
        </button>
        {navGroups.map((g) => (
          <section key={g.label}>
            <h2>{g.label}</h2>
            {g.items.map(([href, label, Icon]) => (
              <Link key={href} href={href} onClick={onClose}>
                <Icon size={18} />
                <span>{label}</span>
              </Link>
            ))}
          </section>
        ))}
        <section>
          <h2>Final review</h2>
          <Link href="/final-seven-days">
            <Flame size={18} />
            Final 7 days
          </Link>
          <Link href="/final-48-hours">
            <TimerReset size={18} />
            Final 48 hours
          </Link>
          <Link href="/readiness-report">
            <GraduationCap size={18} />
            Final report
          </Link>
        </section>
        <section>
          <h2>Administration</h2>
          <Link href="/admin/uploads">
            <Upload size={18} />
            Uploads
          </Link>
          <Link href="/admin/questions">
            <FileCheck2 size={18} />
            Question review
          </Link>
          <Link href="/admin/coverage">
            <BarChart3 size={18} />
            Coverage
          </Link>
        </section>
      </aside>
      {open && (
        <button
          className="scrim"
          onClick={onClose}
          aria-label="Close navigation overlay"
        />
      )}
    </>
  );
}
function Layout({
  children,
  state,
  syncStatus,
}: {
  children: React.ReactNode;
  state: AcademyState;
  syncStatus: SyncStatus;
}) {
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.settings.theme;
    root.style.setProperty("--text-scale", String(state.settings.textScale));
    root.classList.toggle("reduce-motion", state.settings.reducedMotion);
  }, [state.settings]);
  return (
    <>
      <Header
        state={state}
        syncStatus={syncStatus}
        onMenu={() => setMenu(true)}
      />
      <Sidebar open={menu} onClose={() => setMenu(false)} />
      <main id="main-content" className="app-main">
        {children}
      </main>
      <footer>
        <p>{notices.slice(0, 3).join(" ")}</p>
        <p>{notices.slice(3).join(" ")}</p>
      </footer>
    </>
  );
}
function PageTitle({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="title-actions">{actions}</div>}
    </div>
  );
}
function ProgressBar({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="progress-wrap">
      <div className="progress-label">
        <span>{label}</span>
        <strong>{Math.round(v)}%</strong>
      </div>
      <div
        className="progress"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(v)}
      >
        <span style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}
function Empty({
  title,
  copy,
  href,
  label,
}: {
  title: string;
  copy: string;
  href?: string;
  label?: string;
}) {
  return (
    <div className="empty">
      <Sparkles size={28} />
      <h3>{title}</h3>
      <p>{copy}</p>
      {href && (
        <Link className="button" href={href}>
          {label}
        </Link>
      )}
    </div>
  );
}

function LoveCover() {
  const coverRef = useRef<HTMLElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const [leaving, setLeaving] = useState(false);

  const enterAcademy = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      window.location.hash = "/welcome";
      window.scrollTo({ top: 0 });
    }, 320);
  }, [leaving]);

  useEffect(() => {
    const cover = coverRef.current;
    if (!cover) return;
    const startSwipe = (event: PointerEvent) => {
      dragStart.current = { x: event.clientX, y: event.clientY };
    };
    const finishSwipe = (event: PointerEvent) => {
      if (!dragStart.current) return;
      const horizontalDistance = event.clientX - dragStart.current.x;
      const verticalDistance = event.clientY - dragStart.current.y;
      dragStart.current = null;
      if (
        horizontalDistance < -70 &&
        Math.abs(horizontalDistance) > Math.abs(verticalDistance) * 1.2
      )
        enterAcademy();
    };
    cover.addEventListener("pointerdown", startSwipe);
    cover.addEventListener("pointerup", finishSwipe);
    return () => {
      cover.removeEventListener("pointerdown", startSwipe);
      cover.removeEventListener("pointerup", finishSwipe);
    };
  }, [enterAcademy]);

  return (
    <main
      id="main-content"
      ref={coverRef}
      className={`love-cover ${leaving ? "is-leaving" : ""}`}
      data-testid="love-cover"
      aria-label="A welcome message for Saheedah"
    >
      <div className="love-cover-glow love-cover-glow-one" />
      <div className="love-cover-glow love-cover-glow-two" />
      <article className="love-letter">
        <header className="love-letter-header">
          <span aria-hidden="true">🎉📚</span>
          <p>A love note before the learning begins</p>
          <h1>Welcome to Saheedah’s CPC Success Zone</h1>
        </header>

        <div className="love-letter-body">
          <p className="love-letter-salutation">Saheedah, my baby,</p>

          <p>
            Your husband took his precious time, brainpower, patience, Wi-Fi,
            and a few imaginary sleepless nights to help build this website just
            for you. So please, my love, use it well before I start charging you
            monthly subscription fees. 😂
          </p>

          <p>
            This website was created to help you study without feeling
            overwhelmed, understand medical coding in simple language, practice
            plenty of questions, learn how to use your codebooks, and walk into
            your CPC exam feeling prepared and confident.
          </p>

          <p>
            You do not have to know everything today. You only need to keep
            showing up, one lesson, one flashcard, and one practice question at
            a time. Some days will feel easy. Some days, the codes may look like
            they were invented by people who did not want anyone to understand
            them. But do not panic—that is why this website is here.
          </p>

          <div className="love-letter-highlight">
            <p>Whenever you get a question wrong, remember:</p>
            <blockquote>
              You are not failing. You are simply finding out what the exam is
              not allowed to surprise you with later.
            </blockquote>
          </div>

          <p>
            Whenever you feel tired, take a short break, drink some water,
            breathe, and come back. Please do not fight the CPT book, throw the
            ICD-10-CM book across the room, or accuse the modifiers of having a
            personal problem with you. They are only doing their job. 😭😂
          </p>

          <section
            className="love-letter-mission"
            aria-labelledby="mission-title"
          >
            <h2 id="mission-title">Your mission is simple:</h2>
            <ul>
              <li>Show up every day.</li>
              <li>Follow the 30-day plan.</li>
              <li>Use your codebooks.</li>
              <li>Practice the questions.</li>
              <li>Review your mistakes.</li>
              <li>Keep going, even when it feels difficult.</li>
            </ul>
          </section>

          <p>
            Your husband believes in you. Your family believes in you. We are
            all rooting for you, and most importantly, you are more capable than
            you sometimes realize.
          </p>

          <p className="love-letter-affirmations">
            <strong>You are intelligent.</strong>
            <strong>You are hardworking.</strong>
            <strong>You are going to improve every day.</strong>
            <strong>And by exam day, you will walk in like:</strong>
          </p>

          <blockquote className="love-letter-punchline">
            “CPC exam, I hope you studied for me too.” 😌
          </blockquote>

          <p>
            No unnecessary pressure. No fear. Just steady progress, plenty of
            practice, and confidence.
          </p>

          <p>Now take a deep breath, smile, and begin.</p>

          <p className="love-letter-cheer">You’ve got this, Saheedah! ❤️</p>

          <footer className="love-letter-signature">
            <span>With love, encouragement, and absolutely no refunds,</span>
            <strong>Your Husband 😘</strong>
          </footer>
        </div>
      </article>

      <div className="cover-enter-panel">
        <div>
          <span className="swipe-track" aria-hidden="true">
            <ChevronLeft />
            <ChevronLeft />
            <ChevronLeft />
          </span>
          <p>
            <strong>Swipe left to enter</strong>
            <small>or use the button</small>
          </p>
        </div>
        <button className="button large" type="button" onClick={enterAcademy}>
          Begin Saheedah’s journey <ChevronRight />
        </button>
      </div>
    </main>
  );
}

function Welcome({
  state,
  syncStatus,
  syncToken,
}: {
  state: AcademyState;
  syncStatus: SyncStatus;
  syncToken: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const totalProgress = Math.min(
    100,
    Math.round((state.completedDays.length / studyDays.length) * 100),
  );
  const questionsAnswered = state.attempts.reduce(
    (sum, attempt) => sum + attempt.total,
    0,
  );
  const flashcardsReviewed = Object.keys(state.flashcardReviews).length;
  const studyHours = Math.floor(state.studyMinutes / 60);
  const studyRemainder = state.studyMinutes % 60;
  const copySyncLink = async () => {
    if (!syncToken) return;
    await navigator.clipboard.writeText(buildSecretSyncLink(syncToken));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="welcome">
      <nav className="welcome-nav">
        <Link className="brand" href="/welcome">
          <span className="brand-mark">C</span>
          <span>
            <strong>CPC Academy</strong>
            <small>Created for Saheedah Mustapha</small>
          </span>
        </Link>
        <div>
          <Link href="/disclaimers">Disclaimers</Link>
          <Link className="button small" href="/onboarding">
            Build my plan
          </Link>
        </div>
      </nav>
      <section className="hero">
        <div>
          <p className="eyebrow">
            Saheedah’s focused month. A repeatable method.
          </p>
          <h1>
            Saheedah, learn medical coding one confident decision at a time.
          </h1>
          <p className="hero-copy">
            A complete beginner-friendly CPC boot camp with 30 guided days,
            codebook drills, spaced flashcards, original practice, timed mock
            exams, and honest readiness guidance.
          </p>
          <div className="hero-actions">
            <Link className="button large" href="/onboarding">
              Start your 30-day plan <ChevronRight size={18} />
            </Link>
            <Link className="button secondary large" href="/lessons">
              Explore lessons
            </Link>
          </div>
          <div className="hero-proof">
            <span>
              <CheckCircle2 />
              48 substantial lessons
            </span>
            <span>
              <CheckCircle2 />
              1,584 original questions
            </span>
            <span>
              <CheckCircle2 />
              No login required
            </span>
          </div>
        </div>
        <div className="hero-card">
          <p className="eyebrow">TODAY’S METHOD</p>
          <div className="method-step">
            <span>1</span>
            <div>
              <strong>Read the task</strong>
              <small>Know exactly what the question asks.</small>
            </div>
          </div>
          <div className="method-step active">
            <span>2</span>
            <div>
              <strong>Find the clue</strong>
              <small>Mark the detail that can change the answer.</small>
            </div>
          </div>
          <div className="method-step">
            <span>3</span>
            <div>
              <strong>Navigate and verify</strong>
              <small>Index → main section → nearby notes.</small>
            </div>
          </div>
          <blockquote>
            “The index gets you into the neighborhood. The main section confirms
            the address.”
          </blockquote>
        </div>
      </section>
      <section className="welcome-progress" aria-labelledby="progress-heading">
        <div
          className="progress-orbit"
          style={
            { "--progress": `${totalProgress * 3.6}deg` } as React.CSSProperties
          }
          aria-label={`${totalProgress}% of the 30-day plan complete`}
        >
          <div>
            <strong>{totalProgress}%</strong>
            <span>Total progress</span>
          </div>
        </div>
        <div className="welcome-progress-copy">
          <p className="eyebrow">SAHEEDAH’S LIVE PROGRESS</p>
          <h2 id="progress-heading">
            {totalProgress
              ? "Every completed step is adding up."
              : "Your progress will meet you on every device."}
          </h2>
          <p>
            This summary updates automatically as lessons, practice, and study
            days are completed.
          </p>
          <div className="welcome-progress-metrics">
            <span>
              <strong>{state.completedDays.length}/30</strong>
              Study days
            </span>
            <span>
              <strong>{state.completedLessons.length}/48</strong>
              Lessons
            </span>
            <span>
              <strong>{questionsAnswered}</strong>
              Questions
            </span>
            <span>
              <strong>{flashcardsReviewed}/384</strong>
              Flashcards
            </span>
            <span>
              <strong>
                {studyHours}h {studyRemainder}m
              </strong>
              Study time
            </span>
          </div>
          <div className={`welcome-sync-state ${syncStatus.phase}`}>
            {syncStatus.phase === "offline" || syncStatus.phase === "error" ? (
              <CloudOff />
            ) : (
              <Cloud />
            )}
            <div>
              <strong>{syncStatus.message}</strong>
              <small>
                {syncStatus.lastSyncedAt
                  ? `Last synced ${new Date(syncStatus.lastSyncedAt).toLocaleString()}`
                  : syncStatus.enabled
                    ? "Automatic saving is active"
                    : "Use Saheedah’s private link to enable cross-device sync"}
              </small>
            </div>
            {syncToken && (
              <button
                className="button secondary small"
                type="button"
                onClick={copySyncLink}
              >
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy private link"}
              </button>
            )}
          </div>
        </div>
      </section>
      <section className="welcome-grid">
        <article>
          <BookOpen />
          <h2>Learn in plain English</h2>
          <p>
            Every lesson begins at zero, then builds toward technical,
            codebook-ready reasoning.
          </p>
        </article>
        <article>
          <Target />
          <h2>Practice the process</h2>
          <p>
            Guided prompts teach book choice, main terms, verification, notes,
            specificity, and modifiers.
          </p>
        </article>
        <article>
          <Activity />
          <h2>Repair the real error</h2>
          <p>
            Misses become categorized assignments and fresh retests—not vague
            advice to “study more.”
          </p>
        </article>
      </section>
      <section className="notice-strip">
        <strong>Independent study resource</strong>
        <span>
          Not affiliated with or endorsed by AAPC. Current official codebooks
          are required. Readiness never guarantees passing.
        </span>
        <Link href="/disclaimers">Read notices</Link>
      </section>
    </div>
  );
}

function Onboarding({
  state,
  update,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const exam = new Date();
  exam.setDate(exam.getDate() + 30);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<UserProfile>(
    state.profile ?? {
      preferredName: "Saheedah",
      examDate: exam.toISOString().slice(0, 10),
      studyStartDate: today,
      experience: "none",
      healthcareExperience: "none",
      weekdayMinutes: 150,
      weekendMinutes: 240,
      preferredStudyDays: [0, 1, 2, 3, 4, 5, 6],
      lightReviewDay: 0,
      scheduleNotes: "",
      books: {
        icd10: { owned: false, year: 2026 },
        cpt: { owned: false, year: 2026 },
        hcpcs: { owned: false, year: 2026 },
      },
      lessonLength: "standard",
      strongestSubjects: [],
      weakestSubjects: [],
      studyStyle: "mixed",
      pacing: "standard",
    },
  );
  const change = (key: string, value: unknown) =>
    setForm((p) => ({ ...p, [key]: value }));
  const save = () => {
    update((s) => ({ ...s, profile: form }));
    window.location.hash = "/dashboard";
  };
  return (
    <div className="narrow">
      <PageTitle
        eyebrow={`Onboarding · Step ${step} of 3`}
        title={
          step === 1
            ? "Let’s shape the month around your life."
            : step === 2
              ? "Which books are beside you?"
              : "How do you learn best?"
        }
        description="You can change everything later. Skipping details creates a sensible standard plan."
      />
      <div className="stepper">
        <span className={step >= 1 ? "active" : ""} />
        <span className={step >= 2 ? "active" : ""} />
        <span className={step >= 3 ? "active" : ""} />
      </div>
      <form
        className="form-card"
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 3) setStep(step + 1);
          else save();
        }}
      >
        {step === 1 && (
          <div className="form-grid">
            <label>
              Preferred name
              <input
                required
                value={form.preferredName}
                onChange={(e) => change("preferredName", e.target.value)}
                placeholder="What should we call you?"
              />
            </label>
            <label>
              Study start date
              <input
                type="date"
                value={form.studyStartDate}
                onChange={(e) => change("studyStartDate", e.target.value)}
              />
            </label>
            <label>
              Planned exam date
              <input
                type="date"
                value={form.examDate}
                onChange={(e) => change("examDate", e.target.value)}
              />
            </label>
            <label>
              Coding experience
              <select
                value={form.experience}
                onChange={(e) => change("experience", e.target.value)}
              >
                <option value="none">Completely new</option>
                <option value="some">Some coursework</option>
                <option value="working">Work experience</option>
              </select>
            </label>
            <label>
              Healthcare experience
              <select
                value={form.healthcareExperience}
                onChange={(e) => change("healthcareExperience", e.target.value)}
              >
                <option value="none">None</option>
                <option value="some">Some</option>
                <option value="extensive">Extensive</option>
              </select>
            </label>
            <label>
              Weekday study minutes
              <input
                type="number"
                min="15"
                max="720"
                value={form.weekdayMinutes}
                onChange={(e) =>
                  change("weekdayMinutes", Number(e.target.value))
                }
              />
            </label>
            <label>
              Weekend study minutes
              <input
                type="number"
                min="15"
                max="720"
                value={form.weekendMinutes}
                onChange={(e) =>
                  change("weekendMinutes", Number(e.target.value))
                }
              />
            </label>
            <label className="wide">
              Work or school schedule
              <textarea
                value={form.scheduleNotes}
                onChange={(e) => change("scheduleNotes", e.target.value)}
                placeholder="Optional: shifts, classes, or days that need lighter study"
              />
            </label>
          </div>
        )}
        {step === 2 && (
          <div className="book-grid">
            {(["icd10", "cpt", "hcpcs"] as const).map((book) => (
              <div className="book-choice" key={book}>
                <BookOpen />
                <h3>
                  {book === "icd10"
                    ? "ICD-10-CM"
                    : book === "cpt"
                      ? "CPT Professional"
                      : "HCPCS Level II"}
                </h3>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={form.books[book].owned}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        books: {
                          ...p.books,
                          [book]: { ...p.books[book], owned: e.target.checked },
                        },
                      }))
                    }
                  />
                  <span>I own this book</span>
                </label>
                <label>
                  Book year
                  <input
                    type="number"
                    min="2024"
                    max="2026"
                    value={form.books[book].year}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        books: {
                          ...p.books,
                          [book]: {
                            ...p.books[book],
                            year: Number(e.target.value),
                          },
                        },
                      }))
                    }
                  />
                </label>
              </div>
            ))}
          </div>
        )}
        {step === 3 && (
          <div className="form-grid">
            <label>
              Pacing
              <select
                value={form.pacing}
                onChange={(e) => change("pacing", e.target.value)}
              >
                <option value="lighter">Lighter</option>
                <option value="standard">Standard</option>
                <option value="intensive">Intensive</option>
              </select>
            </label>
            <label>
              Lesson length
              <select
                value={form.lessonLength}
                onChange={(e) => change("lessonLength", e.target.value)}
              >
                <option value="short">Short</option>
                <option value="standard">Standard</option>
                <option value="deep">Deep</option>
              </select>
            </label>
            <label>
              Study style
              <select
                value={form.studyStyle}
                onChange={(e) => change("studyStyle", e.target.value)}
              >
                <option value="read">Reading first</option>
                <option value="practice">Practice first</option>
                <option value="mixed">Mixed</option>
              </select>
            </label>
            <label>
              Previous practice score (optional)
              <input
                type="number"
                min="0"
                max="100"
                value={form.previousScore ?? ""}
                onChange={(e) =>
                  change(
                    "previousScore",
                    e.target.value ? Number(e.target.value) : undefined,
                  )
                }
              />
            </label>
            <fieldset className="wide">
              <legend>Topics that feel weakest</legend>
              <div className="chips">
                {[
                  "Terminology",
                  "Anatomy",
                  "ICD-10-CM",
                  "CPT",
                  "Modifiers",
                  "E/M",
                  "Compliance",
                ].map((x) => (
                  <label className="chip-check" key={x}>
                    <input
                      type="checkbox"
                      checked={form.weakestSubjects.includes(x)}
                      onChange={(e) =>
                        change(
                          "weakestSubjects",
                          e.target.checked
                            ? [...form.weakestSubjects, x]
                            : form.weakestSubjects.filter((v) => v !== x),
                        )
                      }
                    />
                    <span>{x}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        )}
        <div className="form-actions">
          {step > 1 ? (
            <button
              type="button"
              className="button secondary"
              onClick={() => setStep(step - 1)}
            >
              <ChevronLeft size={18} />
              Back
            </button>
          ) : (
            <Link href="/dashboard">Use the default plan</Link>
          )}
          <button className="button" type="submit">
            {step === 3 ? "Create my plan" : "Continue"}
            <ChevronRight size={18} />
          </button>
        </div>
      </form>
    </div>
  );
}

function Dashboard({ state }: { state: AcademyState }) {
  const [now] = useState(() => new Date());
  const readiness = calculateReadiness(state);
  const day = Math.min(30, state.completedDays.length + 1);
  const current = studyDays[day - 1];
  const lessonPct = (state.completedLessons.length / lessons.length) * 100;
  const assessmentAttempts = state.attempts.filter((a) =>
    a.type.includes("assessment"),
  );
  const mockAttempts = state.attempts.filter((a) => a.type.includes("mock"));
  const daysRemaining = state.profile
    ? Math.max(
        0,
        Math.ceil(
          (new Date(state.profile.examDate).getTime() - now.getTime()) /
            86400000,
        ),
      )
    : 30;
  return (
    <>
      <PageTitle
        eyebrow={`Good ${now.getHours() < 12 ? "morning" : now.getHours() < 18 ? "afternoon" : "evening"}, ${state.profile?.preferredName ?? "Saheedah"}`}
        title="Your next best study move is ready."
        description="Metrics below come only from your completed work on this device."
        actions={
          <Link className="button" href="/today">
            Continue Day {day}
            <ChevronRight size={18} />
          </Link>
        }
      />
      <div className="dashboard-hero">
        <div>
          <p className="eyebrow">TODAY · DAY {day}</p>
          <h2>{current.topic}</h2>
          <p>{current.summary}</p>
          <div className="pill-row">
            <span>
              <Clock3 />~{current.estimatedMinutes} min
            </span>
            <span>
              <BookOpen />
              {current.lessonIds.length} lesson block
            </span>
            <span>
              <Target />
              {current.questionIds.length} questions
            </span>
          </div>
        </div>
        <div className="countdown">
          <strong>{daysRemaining}</strong>
          <span>days to planned exam</span>
          <small>{state.profile?.examDate ?? "Set a date in onboarding"}</small>
        </div>
      </div>
      <div className="metric-grid">
        <article>
          <span className="metric-icon lavender">
            <BookOpen />
          </span>
          <small>Overall progress</small>
          <strong>{Math.round(lessonPct)}%</strong>
          <ProgressBar value={lessonPct} label="Lessons" />
        </article>
        <article>
          <span className="metric-icon coral">
            <Flame />
          </span>
          <small>Study minutes</small>
          <strong>{state.studyMinutes}</strong>
          <p>{state.completedDays.length} study days completed</p>
        </article>
        <article>
          <span className="metric-icon mint">
            <RefreshCcw />
          </span>
          <small>Flashcards reviewed</small>
          <strong>{Object.keys(state.flashcardReviews).length}</strong>
          <p>
            {
              Object.values(state.flashcardReviews).filter(
                (r) => r.dueDate <= new Date().toISOString().slice(0, 10),
              ).length
            }{" "}
            due today
          </p>
        </article>
        <article>
          <span className="metric-icon gold">
            <GraduationCap />
          </span>
          <small>Readiness</small>
          <strong className="readiness-name">{readiness.level}</strong>
          <p>{readiness.score}/100 evidence score</p>
        </article>
      </div>
      <div className="two-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">TODAY’S PATH</p>
              <h2>Four focused moves</h2>
            </div>
            <span>
              {state.completedDays.includes(day) ? "Complete" : "Not started"}
            </span>
          </div>
          {[
            [
              "Warm-up review",
              `${Math.min(16, current.flashcardIds.length)} flashcards · 5 prior questions`,
              RefreshCcw,
            ],
            [
              "Main lesson",
              lessons.find((l) => l.id === current.lessonIds[0])?.title ??
                current.topic,
              BookOpen,
            ],
            [
              "Codebook drill",
              `${current.codebookExerciseIds.length} guided navigation exercises`,
              Target,
            ],
            [
              "Daily practice",
              `${current.questionIds.length} mixed questions + one timed`,
              Clock3,
            ],
          ].map(([a, b, Icon], i) => (
            <Link href="/today" className="path-row" key={String(a)}>
              <span>{i + 1}</span>
              <Icon />
              <div>
                <strong>{String(a)}</strong>
                <small>{String(b)}</small>
              </div>
              <ChevronRight />
            </Link>
          ))}
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">EVIDENCE</p>
              <h2>Readiness gates</h2>
            </div>
            <Link href="/analytics/readiness">Details</Link>
          </div>
          {Object.entries(readiness.gates).map(([k, v]) => (
            <div className="gate" key={k}>
              <span className={v ? "passed" : ""}>
                {v ? <Check /> : <Clock3 />}
              </span>
              <div>
                <strong>{k.replace(/([A-Z])/g, " $1")}</strong>
                <small>{v ? "Gate met" : "More evidence needed"}</small>
              </div>
            </div>
          ))}
          <p className="fine-print">{readiness.disclaimer}</p>
        </section>
      </div>
      <div className="three-col">
        <section className="panel">
          <h3>Assessment trend</h3>
          {assessmentAttempts.length ? (
            <p>
              {assessmentAttempts
                .map((a) => Math.round((a.correct / a.total) * 100))
                .join("% → ")}
              %
            </p>
          ) : (
            <Empty
              title="No assessment yet"
              copy="Week 1 unlocks a cumulative check."
              href="/assessments"
              label="View assessments"
            />
          )}
        </section>
        <section className="panel">
          <h3>Mock performance</h3>
          {mockAttempts.length ? (
            <p>
              {mockAttempts
                .map((a) => Math.round((a.correct / a.total) * 100))
                .join("% · ")}
              %
            </p>
          ) : (
            <Empty
              title="Mocks come later"
              copy="Build foundations before the first full timed attempt."
              href="/mock-exams"
              label="See mock plan"
            />
          )}
        </section>
        <section className="panel">
          <h3>Error repair</h3>
          {state.errors.length ? (
            <p>
              {state.errors.filter((e) => e.corrected).length} of{" "}
              {state.errors.length} misunderstandings corrected.
            </p>
          ) : (
            <Empty
              title="Clean slate"
              copy="Incorrect practice answers will appear here automatically."
              href="/questions"
              label="Practice now"
            />
          )}
        </section>
      </div>
    </>
  );
}

function StudyPlan({
  state,
  update,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
}) {
  const plan = generatePersonalizedPlan(
    studyDays,
    state.profile ?? {
      preferredName: "Learner",
      examDate: "",
      studyStartDate: "",
      experience: "none",
      healthcareExperience: "none",
      weekdayMinutes: 150,
      weekendMinutes: 240,
      preferredStudyDays: [0, 1, 2, 3, 4, 5, 6],
      lightReviewDay: 0,
      scheduleNotes: "",
      books: {
        icd10: { owned: false, year: 2026 },
        cpt: { owned: false, year: 2026 },
        hcpcs: { owned: false, year: 2026 },
      },
      lessonLength: "standard",
      strongestSubjects: [],
      weakestSubjects: [],
      studyStyle: "mixed",
      pacing: "standard",
    },
  );
  const recovery = recoverMissedDays(
    studyDays,
    state.completedDays,
    Math.min(30, state.completedDays.length + 2),
    state.profile?.weekdayMinutes ?? 150,
  );
  return (
    <>
      <PageTitle
        eyebrow="YOUR MONTH"
        title="Thirty days, sequenced on purpose."
        description="Essential navigation, assessments, and mock days remain protected when life interrupts."
      />
      <div className="recovery-banner">
        <RefreshCcw />
        <div>
          <strong>Missed-day recovery is active</strong>
          <p>
            {recovery.message} Protected days:{" "}
            {recovery.protectedDays.join(", ") || "none due yet"}.
          </p>
        </div>
      </div>
      <div className="plan-list">
        {plan.map((d) => (
          <article
            className={`day-card ${state.completedDays.includes(d.day) ? "complete" : ""}`}
            key={d.day}
          >
            <div className="day-number">
              <small>DAY</small>
              <strong>{d.day}</strong>
            </div>
            <div>
              <p className="eyebrow">{d.phase}</p>
              <h2>{d.topic}</h2>
              <p>{d.objectives[0]}</p>
              <div className="pill-row">
                <span>
                  <Clock3 />
                  {d.estimatedMinutes} min
                </span>
                <span>
                  <BookOpen />
                  {d.lessonIds.length} lesson
                  {d.lessonIds.length === 1 ? "" : "s"}
                </span>
                <span>
                  <Target />
                  {d.questionIds.length} questions
                </span>
              </div>
            </div>
            <div className="day-actions">
              <button
                className={`icon-button ${state.completedDays.includes(d.day) ? "done" : ""}`}
                aria-label={`Mark day ${d.day} ${state.completedDays.includes(d.day) ? "incomplete" : "complete"}`}
                onClick={() =>
                  update((s) => ({
                    ...s,
                    completedDays: s.completedDays.includes(d.day)
                      ? s.completedDays.filter((x) => x !== d.day)
                      : [...s.completedDays, d.day],
                  }))
                }
              >
                {state.completedDays.includes(d.day) ? <Check /> : <span />}
              </button>
              <Link
                className="button secondary small"
                href={`/today?day=${d.day}`}
              >
                Open
              </Link>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function Today({
  state,
  update,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
}) {
  const params = new URLSearchParams(
    typeof window !== "undefined"
      ? (window.location.hash.split("?")[1] ?? window.location.search)
      : "",
  );
  const n =
    Number(params.get("day")) || Math.min(30, state.completedDays.length + 1);
  const d = studyDays[n - 1];
  const lesson = lessons.find((l) => l.id === d.lessonIds[0])!;
  const complete = state.completedDays.includes(n);
  return (
    <>
      <PageTitle
        eyebrow={`DAY ${n} · ${d.phase}`}
        title={d.topic}
        description={d.summary}
        actions={
          <button
            className="button"
            onClick={() =>
              update((s) => ({
                ...s,
                completedDays: complete
                  ? s.completedDays.filter((x) => x !== n)
                  : [...s.completedDays, n],
                studyMinutes: complete
                  ? Math.max(0, s.studyMinutes - d.estimatedMinutes)
                  : s.studyMinutes + d.estimatedMinutes,
                lastStudyDate: new Date().toISOString().slice(0, 10),
              }))
            }
          >
            {complete ? (
              <>
                <Check />
                Day complete
              </>
            ) : (
              "Mark day complete"
            )}
          </button>
        }
      />
      <div className="session-layout">
        <aside className="session-nav">
          <p className="eyebrow">SESSION MAP</p>
          {[
            "Warm-up review",
            "Main lesson",
            "Guided codebook practice",
            "Daily questions",
            "Correction session",
            "Daily summary",
          ].map((x, i) => (
            <Link href={`#session-${i + 1}`} key={x}>
              <span>{i + 1}</span>
              {x}
            </Link>
          ))}
          <div className="session-time">
            <Clock3 />
            <strong>{d.estimatedMinutes} minutes</strong>
            <small>Take a short reset every 25–40 minutes.</small>
          </div>
        </aside>
        <div className="session-content">
          <section id="session-1" className="lesson-section">
            <p className="eyebrow">1 · WARM-UP</p>
            <h2>Wake up yesterday’s learning</h2>
            <ul className="check-list">
              <li>
                Review {Math.min(16, d.flashcardIds.length)} due flashcards.
              </li>
              <li>Answer 3–5 questions from prior weak topics.</li>
              <li>Complete one 90-second book-navigation drill.</li>
              <li>Say yesterday’s most important rule out loud.</li>
            </ul>
            <Link className="button secondary" href="/flashcards">
              Open due flashcards
            </Link>
          </section>
          <section id="session-2" className="lesson-section">
            <p className="eyebrow">2 · MAIN LESSON</p>
            <h2>{lesson.title}</h2>
            <p className="lead">{lesson.explainLikeNew}</p>
            <div className="callout">
              <strong>Why it matters</strong>
              <p>{lesson.whyItMatters}</p>
            </div>
            {lesson.plainEnglish.map((p) => (
              <p key={p}>{p}</p>
            ))}
            <Link className="button secondary" href={`/lessons/${lesson.slug}`}>
              Read the full lesson
            </Link>
          </section>
          <section id="session-3" className="lesson-section">
            <p className="eyebrow">3 · GUIDED CODEBOOK PRACTICE</p>
            <h2>Use the same safe sequence every time</h2>
            <ol className="number-list">
              {lesson.workedExample.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
            <div className="callout gold">
              <strong>Today’s exercise</strong>
              <p>{lesson.codebookExercise}</p>
            </div>
            <Link className="button secondary" href="/codebook-lab">
              Open the laboratory
            </Link>
          </section>
          <section id="session-4" className="lesson-section">
            <p className="eyebrow">4 · DAILY QUESTIONS</p>
            <h2>Mix current, review, weak, challenge, and timed work</h2>
            <p>
              Your set follows the default 40/25/20/10/5 personalization
              pattern.
            </p>
            <Link className="button" href="/practice/guided">
              Begin guided questions
            </Link>
          </section>
          <section id="session-5" className="lesson-section">
            <p className="eyebrow">5 · CORRECTION SESSION</p>
            <h2>Diagnose the miss, not just the score</h2>
            <div className="question-prompts">
              {[
                "What concept was misunderstood?",
                "What clue was missed?",
                "Was the wrong main term selected?",
                "Did I stop at the index?",
                "Was anatomy, a note, a modifier, or time pressure involved?",
              ].map((x) => (
                <span key={x}>{x}</span>
              ))}
            </div>
            <Link className="button secondary" href="/errors">
              Review error log
            </Link>
          </section>
          <section id="session-6" className="lesson-section">
            <p className="eyebrow">6 · DAILY SUMMARY</p>
            <h2>Close the loop</h2>
            <p>
              <strong>Most important fact:</strong> {lesson.rememberTomorrow}
            </p>
            <p>
              <strong>Tomorrow:</strong> {d.nextDayPreview}
            </p>
          </section>
        </div>
      </div>
    </>
  );
}

function LessonLibrary({
  path,
  state,
  update,
}: {
  path: string;
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
}) {
  const slug = path.split("/")[2];
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("All");
  if (slug) {
    const l = lessons.find((x) => x.slug === slug);
    if (!l)
      return (
        <Empty
          title="Lesson not found"
          copy="Return to the library to choose a lesson."
          href="/lessons"
          label="Lesson library"
        />
      );
    const completed = state.completedLessons.includes(l.id);
    return (
      <article className="lesson-reader">
        <Link className="back-link" href="/lessons">
          <ChevronLeft />
          Lesson library
        </Link>
        <PageTitle
          eyebrow={`${l.domain} · ${l.durationMinutes} MIN`}
          title={l.title}
          description={l.explainLikeNew}
          actions={
            <button
              className="button"
              onClick={() =>
                update((s) => ({
                  ...s,
                  completedLessons: completed
                    ? s.completedLessons.filter((x) => x !== l.id)
                    : [...s.completedLessons, l.id],
                }))
              }
            >
              {completed ? (
                <>
                  <Check />
                  Completed
                </>
              ) : (
                "Mark complete"
              )}
            </button>
          }
        />
        <div className="lesson-meta">
          <span>Difficulty {l.difficulty}/5</span>
          <span>{l.codebookRequired}</span>
          <span>
            {l.codeYearStatus} · {l.codeYear}
          </span>
        </div>
        <section>
          <h2>What you will be able to do</h2>
          <ul>
            {l.objectives.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Start with the simple version</h2>
          {l.plainEnglish.map((x) => (
            <p key={x}>{x}</p>
          ))}
          <div className="callout">
            <strong>Try this analogy</strong>
            <p>{l.analogy}</p>
          </div>
        </section>
        <section>
          <h2>Now add technical precision</h2>
          <p>{l.technicalExplanation}</p>
          <h3>Relevant anatomy</h3>
          <p>{l.relevantAnatomy}</p>
        </section>
        <section>
          <h2>Read the documentation</h2>
          <blockquote>{l.documentationExample}</blockquote>
          <p>{l.medicalExample}</p>
        </section>
        <section>
          <h2>Worked codebook example</h2>
          <ol className="number-list">
            {l.workedExample.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        </section>
        <section>
          <h2>Common mistakes</h2>
          <ul className="warning-list">
            {l.commonMistakes.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <div className="callout gold">
            <strong>Exam clue</strong>
            <p>{l.examClue}</p>
          </div>
        </section>
        <section>
          <h2>Check your understanding</h2>
          <p>{l.knowledgeCheck}</p>
          <Link className="button" href={`/practice/guided?lesson=${l.id}`}>
            Practice this lesson
          </Link>
        </section>
        <section>
          <h2>Tomorrow’s memory</h2>
          <p className="lead">{l.rememberTomorrow}</p>
          <p>Recommended review: in {l.recommendedReviewDays} days.</p>
        </section>
      </article>
    );
  }
  const domains = ["All", ...new Set(lessons.map((l) => l.domain))];
  const filtered = lessons.filter(
    (l) =>
      (domain === "All" || l.domain === domain) &&
      `${l.title} ${l.keyTerms.join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <PageTitle
        eyebrow="48 SUBSTANTIAL LESSONS"
        title="Build from first principles to timed application."
        description="Filter by subject or search a term. Each lesson includes plain English, technical detail, anatomy, documentation, codebook practice, errors, and review."
      />
      <div className="filterbar">
        <label>
          <Search />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lessons"
          />
        </label>
        <select
          aria-label="Filter lessons by domain"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
        >
          {domains.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>
      <div className="lesson-grid">
        {filtered.map((l) => (
          <article key={l.id}>
            <div className="card-top">
              <span className="subject-pill">{l.domain}</span>
              {state.completedLessons.includes(l.id) && (
                <CheckCircle2 className="success" />
              )}
            </div>
            <h2>{l.title}</h2>
            <p>{l.explainLikeNew}</p>
            <div className="lesson-stats">
              <span>
                <Clock3 />
                {l.durationMinutes} min
              </span>
              <span>Level {l.difficulty}</span>
              <span>{l.codebookRequired}</span>
            </div>
            <Link href={`/lessons/${l.slug}`}>
              Open lesson <ChevronRight />
            </Link>
          </article>
        ))}
      </div>
    </>
  );
}

function CodebookLab({ setup = false }: { setup?: boolean }) {
  const [book, setBook] = useState(setup ? "Setup" : "ICD-10-CM");
  const [index, setIndex] = useState(0);
  const filtered = setup
    ? exercises.slice(0, 12)
    : exercises
        .filter((e) =>
          book === "ICD-10-CM"
            ? e.book.includes("ICD")
            : book === "CPT"
              ? e.book === "CPT"
              : e.book.includes("HCPCS"),
        )
        .slice(0, 30);
  const ex = filtered[index % filtered.length];
  const [reveal, setReveal] = useState(false);
  if (setup)
    return (
      <>
        <PageTitle
          eyebrow="BOOK SETUP"
          title="Build speed without overcrowding the page."
          description="Use the same books in practice that you plan to use on exam day, and verify AAPC’s current annotation and tabbing rules."
        />
        <div className="setup-grid">
          <section className="panel">
            <h2>Editable setup checklist</h2>
            {[
              "Tab major sections and indexes",
              "Choose one color per codebook purpose",
              "Highlight only decisive guidelines",
              "Keep notes brief and coding-related",
              "Avoid copied questions or long passages",
              "Practice ten random section locations",
              "Re-check current AAPC policy",
            ].map((x) => (
              <label className="check-row" key={x}>
                <input type="checkbox" />
                <span>{x}</span>
              </label>
            ))}
          </section>
          <section className="panel">
            <h2>Suggested color system</h2>
            <div className="color-key">
              <span className="blue" />
              Section headings
              <div />
              <span className="yellow" />
              Instructional notes
              <div />
              <span className="pink" />
              Modifier decisions
              <div />
              <span className="green" />
              Personal error reminders
            </div>
            <p className="fine-print">
              This is a learning suggestion, not an AAPC requirement. Keep pages
              readable.
            </p>
          </section>
        </div>
        <CodebookLab />{" "}
      </>
    );
  return (
    <>
      <PageTitle
        eyebrow="CODEBOOK NAVIGATION LAB"
        title="Practice the decision before the code."
        description="These drills teach book choice, main terms, index use, verification, instructions, specificity, and documentation support."
      />
      <div className="tabs">
        {["ICD-10-CM", "CPT", "HCPCS Level II"].map((x) => (
          <button
            className={book === x ? "active" : ""}
            onClick={() => {
              setBook(x);
              setIndex(0);
              setReveal(false);
            }}
            key={x}
          >
            {x}
          </button>
        ))}
      </div>
      <div className="lab-card">
        <div className="lab-progress">
          <span>
            Drill {index + 1} of {filtered.length}
          </span>
          <ProgressBar
            value={((index + 1) / filtered.length) * 100}
            label="Lab progress"
          />
        </div>
        <p className="eyebrow">{ex?.topic}</p>
        <h2>{ex?.prompt}</h2>
        <div className="guided-steps">
          {ex?.steps.map((x, i) => (
            <div key={x}>
              <span>{i + 1}</span>
              <p>{x}</p>
            </div>
          ))}
        </div>
        {reveal ? (
          <div className="answer-box">
            <CheckCircle2 />
            <div>
              <strong>Model answer</strong>
              <p>{ex?.answer}</p>
            </div>
          </div>
        ) : (
          <button className="button" onClick={() => setReveal(true)}>
            Reveal model answer
          </button>
        )}
        <div className="lab-actions">
          <button
            className="button secondary"
            disabled={index === 0}
            onClick={() => {
              setIndex(index - 1);
              setReveal(false);
            }}
          >
            <ChevronLeft />
            Previous
          </button>
          <button
            className="button"
            onClick={() => {
              setIndex((index + 1) % filtered.length);
              setReveal(false);
            }}
          >
            Next drill
            <ChevronRight />
          </button>
        </div>
      </div>
    </>
  );
}

function Flashcards({
  state,
  update,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
}) {
  const [topic, setTopic] = useState("All");
  const [query, setQuery] = useState("");
  const [idx, setIdx] = useState(0);
  const [flip, setFlip] = useState(false);
  const topics = ["All", ...new Set(flashcards.map((f) => f.topic))];
  const list = flashcards.filter(
    (f) =>
      (topic === "All" || f.topic === topic) &&
      `${f.front} ${f.back}`.toLowerCase().includes(query.toLowerCase()),
  );
  const card = list[idx % Math.max(1, list.length)];
  const rate = (rating: "known" | "unsure" | "difficult") => {
    update((s) => ({
      ...s,
      flashcardReviews: {
        ...s.flashcardReviews,
        [card.id]: {
          ...scheduleFlashcard(s.flashcardReviews[card.id], rating),
          cardId: card.id,
        },
      },
    }));
    setIdx((idx + 1) % list.length);
    setFlip(false);
  };
  return (
    <>
      <PageTitle
        eyebrow={`${Object.keys(state.flashcardReviews).length} REVIEWED · ${flashcards.length} TOTAL`}
        title="Recall it before the book has to remind you."
        description="Rate honestly. Difficult cards return sooner; known cards earn a longer interval."
      />
      <div className="filterbar">
        <label>
          <Search />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIdx(0);
            }}
            placeholder="Search cards"
          />
        </label>
        <select
          aria-label="Flashcard topic"
          value={topic}
          onChange={(e) => {
            setTopic(e.target.value);
            setIdx(0);
          }}
        >
          {topics.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      {card ? (
        <div className="flash-stage">
          <button
            className={`flashcard ${flip ? "flipped" : ""}`}
            onClick={() => setFlip(!flip)}
            aria-label={
              flip ? "Show flashcard question" : "Show flashcard answer"
            }
          >
            <span className="subject-pill">{card.topic}</span>
            <p className="eyebrow">{flip ? "ANSWER" : "QUESTION"}</p>
            <h2>{flip ? card.back : card.front}</h2>
            <small>Tap or press Enter to flip</small>
          </button>
          <div className="rating-row">
            <button
              className="button difficult"
              onClick={() => rate("difficult")}
            >
              Difficult <kbd>1</kbd>
            </button>
            <button className="button unsure" onClick={() => rate("unsure")}>
              Unsure <kbd>2</kbd>
            </button>
            <button className="button known" onClick={() => rate("known")}>
              Known <kbd>3</kbd>
            </button>
          </div>
          <div className="flash-nav">
            <button
              className="icon-button"
              onClick={() => {
                setIdx((idx - 1 + list.length) % list.length);
                setFlip(false);
              }}
              aria-label="Previous card"
            >
              <ChevronLeft />
            </button>
            <span>
              {idx + 1} of {list.length}
            </span>
            <button
              className="icon-button"
              onClick={() => {
                setIdx((idx + 1) % list.length);
                setFlip(false);
              }}
              aria-label="Next card"
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      ) : (
        <Empty
          title="No cards match"
          copy="Change the search or topic filter."
        />
      )}
    </>
  );
}

function Practice({
  state,
  update,
  ids,
  title = "Guided practice",
  timed = false,
  type = "practice",
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
  ids?: string[];
  title?: string;
  timed?: boolean;
  type?: string;
}) {
  const pool = useMemo(
    () =>
      ids
        ? ids.map((id) => questions.find((q) => q.id === id)!).filter(Boolean)
        : questions.slice(0, 20),
    [ids],
  );
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [eliminated, setEliminated] = useState<string[]>([]);
  const [started] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(
    timed ? Math.max(60, pool.length * 144) : 0,
  );
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!timed || done) return;
    const t = setInterval(
      () =>
        setSeconds((s) => {
          if (s <= 1) {
            clearInterval(t);
            setDone(true);
            return 0;
          }
          return s - 1;
        }),
      1000,
    );
    return () => clearInterval(t);
  }, [timed, done]);
  const q = pool[idx];
  const flagged = state.bookmarks.includes(q.id);
  const correct = checked && scoreAnswer(q, selected);
  const submit = () => {
    setChecked(true);
    setAnswers((a) => ({ ...a, [q.id]: selected }));
    if (!scoreAnswer(q, selected))
      update((s) => ({
        ...s,
        errors: [
          ...s.errors,
          makeErrorEntry(q, selected, "Did not know the concept"),
        ],
      }));
  };
  const finish = () => {
    const final = { ...answers, [q.id]: selected };
    const count = pool.filter((x) => scoreAnswer(x, final[x.id] ?? [])).length;
    const domainScores = Object.fromEntries(
      [...new Set(pool.map((x) => x.domain))].map((d) => {
        const qs = pool.filter((x) => x.domain === d);
        return [
          d,
          Math.round(
            (qs.filter((x) => scoreAnswer(x, final[x.id] ?? [])).length /
              qs.length) *
              100,
          ),
        ];
      }),
    );
    const attempt: Attempt = {
      id: `attempt-${Date.now()}`,
      type,
      questionIds: pool.map((x) => x.id),
      answers: final,
      correct: count,
      total: pool.length,
      startedAt: new Date(started).toISOString(),
      completedAt: new Date().toISOString(),
      seconds: Math.round((Date.now() - started) / 1000),
      domainScores,
    };
    update((s) => ({ ...s, attempts: [...s.attempts, attempt] }));
    setDone(true);
  };
  if (done) {
    const latest = state.attempts.at(-1);
    return (
      <div className="result-card">
        <CheckCircle2 />
        <p className="eyebrow">SESSION COMPLETE</p>
        <h1>
          {latest
            ? Math.round((latest.correct / latest.total) * 100)
            : Math.round(
                (pool.filter((x) => scoreAnswer(x, answers[x.id] ?? []))
                  .length /
                  pool.length) *
                  100,
              )}
          %
        </h1>
        <p>
          Your misses were added to the error log with targeted review links. A
          score is evidence, not a verdict.
        </p>
        <div className="hero-actions">
          <Link className="button" href="/errors">
            Review errors
          </Link>
          <Link className="button secondary" href="/questions">
            New practice set
          </Link>
        </div>
      </div>
    );
  }
  return (
    <>
      <PageTitle
        eyebrow={
          timed
            ? `TIMED · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
            : "LEARN MODE"
        }
        title={title}
        description={`Question ${idx + 1} of ${pool.length}. ${q.multipleSelect ? "Select every supported answer." : "Choose the single best answer."}`}
      />
      <div className="practice-layout">
        <div className="question-card">
          <div className="question-meta">
            <span>{q.domain}</span>
            <span>Level {q.difficulty}</span>
            <span>{q.estimatedSeconds} sec target</span>
            <button
              className="text-button"
              aria-pressed={flagged}
              onClick={() =>
                update((s) => ({
                  ...s,
                  bookmarks: flagged
                    ? s.bookmarks.filter((id) => id !== q.id)
                    : [...s.bookmarks, q.id],
                }))
              }
            >
              <Bookmark />
              {flagged ? "Flagged" : "Flag"}
            </button>
            <button
              className="text-button"
              onClick={() => {
                const note = window.prompt(
                  "What should the content reviewer check? Do not include patient information.",
                );
                if (note)
                  update((s) => ({
                    ...s,
                    admin: {
                      ...s.admin,
                      learnerReports: [
                        ...s.admin.learnerReports,
                        {
                          questionId: q.id,
                          type: "learner-question-report",
                          note,
                          date: new Date().toISOString(),
                        },
                      ],
                    },
                  }));
              }}
            >
              Report issue
            </button>
          </div>
          <p className="scenario">{q.scenario}</p>
          <h2>{q.stem}</h2>
          <div className="options">
            {q.options.map((o) => (
              <div className="option-row" key={o.id}>
                <button
                  disabled={checked || eliminated.includes(o.id)}
                  onClick={() =>
                    setSelected((p) =>
                      q.multipleSelect
                        ? p.includes(o.id)
                          ? p.filter((x) => x !== o.id)
                          : [...p, o.id]
                        : [o.id],
                    )
                  }
                  className={`${selected.includes(o.id) ? "selected" : ""} ${eliminated.includes(o.id) ? "eliminated" : ""} ${checked ? (o.isCorrect ? "correct" : selected.includes(o.id) ? "incorrect" : "") : ""}`}
                >
                  <span>{o.id}</span>
                  <div>
                    <strong>{o.text}</strong>
                    {checked && <small>{o.explanation}</small>}
                  </div>
                  {checked && o.isCorrect ? (
                    <Check />
                  ) : checked && selected.includes(o.id) ? (
                    <X />
                  ) : null}
                </button>
                {!checked && (
                  <button
                    className="eliminate-button"
                    aria-pressed={eliminated.includes(o.id)}
                    onClick={() => {
                      setSelected((p) => p.filter((id) => id !== o.id));
                      setEliminated((p) =>
                        p.includes(o.id)
                          ? p.filter((id) => id !== o.id)
                          : [...p, o.id],
                      );
                    }}
                  >
                    {eliminated.includes(o.id) ? "Restore" : "Eliminate"} {o.id}
                  </button>
                )}
              </div>
            ))}
          </div>
          {checked ? (
            <div className={`feedback ${correct ? "right" : "wrong"}`}>
              <strong>
                {correct
                  ? "Correct — your process held."
                  : "Not yet — repair the decision."}
              </strong>
              <p>{q.beginnerExplanation}</p>
              <ol>
                {q.reasoningSteps.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ol>
              <div className="feedback-grid">
                <div>
                  <small>Key clue</small>
                  <strong>{q.keyClue}</strong>
                </div>
                <div>
                  <small>Book to open</small>
                  <strong>{q.firstCodebook}</strong>
                </div>
                <div>
                  <small>Main term</small>
                  <strong>{q.mainTerm}</strong>
                </div>
                <div>
                  <small>Common trap</small>
                  <strong>{q.commonTrap}</strong>
                </div>
              </div>
              <p>
                <strong>Mini-check:</strong> In a new scenario, what would you
                verify after finding “{q.mainTerm}” in the index?
              </p>
            </div>
          ) : null}
          <div className="question-actions">
            {!checked ? (
              <button
                className="button"
                disabled={!selected.length}
                onClick={submit}
              >
                Check answer
              </button>
            ) : idx < pool.length - 1 ? (
              <button
                className="button"
                onClick={() => {
                  setIdx(idx + 1);
                  setSelected([]);
                  setEliminated([]);
                  setChecked(false);
                }}
              >
                Next question
                <ChevronRight />
              </button>
            ) : (
              <button className="button" onClick={finish}>
                Finish session
              </button>
            )}
          </div>
        </div>
        <aside className="question-sidebar">
          <h3>Guided checklist</h3>
          {[
            "What is being asked?",
            "Which clues matter?",
            `Open ${q.firstCodebook}`,
            `Main term: ${q.mainTerm}`,
            "Index or section map",
            "Verify in main section",
            "Read nearby notes",
            "Check specificity",
            "Evaluate modifiers",
            "Confirm support",
          ].map((x, i) => (
            <div key={x}>
              <span>{i + 1}</span>
              {x}
            </div>
          ))}
          <p className="fine-print">
            Source concepts: {q.sourceIds.join(", ")} · {q.codeYear} ·{" "}
            {q.validationStatus}
          </p>
        </aside>
      </div>
    </>
  );
}

function QuestionBank({
  state,
  update,
  custom = false,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
  custom?: boolean;
}) {
  const [domain, setDomain] = useState("All");
  const [difficulty, setDifficulty] = useState(0);
  const [count, setCount] = useState(custom ? 10 : 20);
  const [mode, setMode] = useState("Learn mode");
  const [started, setStarted] = useState(false);
  const domains = ["All", ...new Set(questions.map((q) => q.domain))];
  const filteredBase = questions.filter(
    (q) =>
      (domain === "All" || q.domain === domain) &&
      (!difficulty || q.difficulty === difficulty),
  );
  const errorQuestionIds = new Set(
    state.errors.map((error) => error.questionId),
  );
  const weakDomains = new Set(state.errors.map((error) => error.topic));
  const modeFiltered =
    mode === "Mistake repair"
      ? filteredBase.filter((question) => errorQuestionIds.has(question.id))
      : mode === "Weak-area"
        ? filteredBase.filter((question) => weakDomains.has(question.domain))
        : filteredBase;
  const filtered = (modeFiltered.length ? modeFiltered : filteredBase).slice(
    0,
    count,
  );
  if (started)
    return (
      <Practice
        state={state}
        update={update}
        ids={filtered.map((q) => q.id)}
        title={custom ? `Custom quiz · ${mode}` : mode}
        timed={mode === "Timed"}
        type={`practice:${mode.toLowerCase().replaceAll(" ", "-")}`}
      />
    );
  return (
    <>
      <PageTitle
        eyebrow={`${questions.length.toLocaleString()} VALIDATED QUESTIONS`}
        title={
          custom
            ? "Build a quiz for the skill you need."
            : "Practice explanations, not answer patterns."
        }
        description="Every option explains its logic. Current-year mode excludes historical, retired, outdated, and unapproved material."
      />
      <div className="builder-card">
        <label>
          Topic
          <select value={domain} onChange={(e) => setDomain(e.target.value)}>
            {domains.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          Difficulty
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(Number(e.target.value))}
          >
            <option value={0}>Mixed levels</option>
            {[1, 2, 3, 4, 5].map((x) => (
              <option key={x} value={x}>
                Level {x}
              </option>
            ))}
          </select>
        </label>
        <label>
          Questions
          <select
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          >
            {[5, 10, 20, 25, 50].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Mode
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option>Learn mode</option>
            <option>Guided codebook</option>
            <option>Tutor hints</option>
            <option>Timed</option>
            <option>Weak-area</option>
            <option>Mistake repair</option>
          </select>
        </label>
        <div className="builder-summary">
          <strong>{filtered.length}</strong>
          <span>questions ready</span>
          <small>
            {domain} · {difficulty ? `Level ${difficulty}` : "mixed difficulty"}
          </small>
        </div>
        <button className="button large" onClick={() => setStarted(true)}>
          Begin quiz
          <ChevronRight />
        </button>
      </div>
      <div className="mode-grid">
        {[
          [
            "Guided codebook",
            "Step through book, main term, verification, and notes.",
            "/practice/guided",
          ],
          [
            "Weak-area mode",
            "Prioritize domains with low accuracy or repeat errors.",
            "/remediation",
          ],
          [
            "Timed mode",
            "Build speed while preserving your verification process.",
            "/mock-exams",
          ],
          [
            "Historical mode",
            "Review old concepts with visible warnings; never used for readiness.",
            "/admin/content",
          ],
        ].map(([a, b, c]) => (
          <Link href={c} key={a}>
            <Target />
            <h3>{a}</h3>
            <p>{b}</p>
            <span>
              Open <ChevronRight />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}

function AssessmentsPage({
  state,
  update,
  mocks = false,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
  mocks?: boolean;
}) {
  const [active, setActive] = useState<{
    title: string;
    ids: string[];
    type: string;
  } | null>(null);
  const list = mocks ? [...mockPools, ...fiftyExams] : assessments;
  if (active)
    return (
      <Practice
        state={state}
        update={update}
        ids={active.ids}
        title={active.title}
        timed
        type={active.type}
      />
    );
  return (
    <>
      <PageTitle
        eyebrow={mocks ? "REALISTIC TIMING" : "FOUR CUMULATIVE CHECKS"}
        title={
          mocks
            ? "Practice the full four-hour decision rhythm."
            : "Measure retention before gaps become habits."
        }
        description={
          mocks
            ? "Five fresh 100-question pools and ten 50-question exams use configurable timing and do not repeat identical pools for readiness."
            : "Each report shows topic scores, time, easy misses, strong answers, error patterns, change, and next assignments."
        }
      />
      <div className="assessment-grid">
        {list.map((a, i) => {
          const ids = "questionIds" in a ? a.questionIds : [];
          const previous = state.attempts.filter(
            (x) => x.type === `${mocks ? "mock" : "assessment"}:${a.id}`,
          );
          return (
            <article key={a.id}>
              <span className="number-badge">{i + 1}</span>
              <p className="eyebrow">
                {ids.length} QUESTIONS · {a.timeMinutes} MIN
              </p>
              <h2>{a.title}</h2>
              <p>
                {mocks
                  ? "Mixed current-year domains, flags, answer elimination, and automatic scoring."
                  : "domains" in a
                    ? (a as { domains: string[] }).domains.join(" · ")
                    : ""}
              </p>
              {previous.length ? (
                <strong>
                  Best:{" "}
                  {Math.max(
                    ...previous.map((x) =>
                      Math.round((x.correct / x.total) * 100),
                    ),
                  )}
                  %
                </strong>
              ) : (
                <span className="not-taken">Not yet taken</span>
              )}
              <button
                className="button"
                onClick={() =>
                  setActive({
                    title: a.title,
                    ids,
                    type: `${mocks ? "mock" : "assessment"}:${a.id}`,
                  })
                }
              >
                {previous.length ? "Retake with fresh pool" : "Start"}
                <ChevronRight />
              </button>
            </article>
          );
        })}
      </div>
    </>
  );
}

function ErrorLog({
  state,
  update,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
}) {
  if (!state.errors.length)
    return (
      <>
        <PageTitle
          eyebrow="AUTOMATIC ERROR LOG"
          title="Turn each miss into a correction."
          description="Wrong answers appear here with the concept, clue, category, review date, and retest state."
        />
        <Empty
          title="No errors recorded yet"
          copy="Complete a practice set. Incorrect answers are added automatically."
          href="/questions"
          label="Start practice"
        />
      </>
    );
  return (
    <>
      <PageTitle
        eyebrow={`${state.errors.length} RECORDED MISSES`}
        title="Name the error. Repair the process."
        description="Recurring categories become targeted assignments and next-day retests."
      />
      <div className="error-list">
        {state.errors.map((e) => (
          <article key={e.id}>
            <div>
              <span className="subject-pill">{e.topic}</span>
              <small>
                {new Date(e.date).toLocaleDateString()} · Review {e.reviewDate}
              </small>
            </div>
            <h2>{questions.find((q) => q.id === e.questionId)?.stem}</h2>
            <p>{e.explanation}</p>
            <div className="error-meta">
              <span>
                <strong>Category</strong>
                {e.category}
              </span>
              <span>
                <strong>Your answer</strong>
                {e.learnerAnswer.join(", ") || "No answer"}
              </span>
              <span>
                <strong>Correct answer</strong>
                {e.correctAnswer.join(", ")}
              </span>
            </div>
            <textarea
              aria-label="Personal error note"
              placeholder="What clue will you notice next time?"
              value={e.notes}
              onChange={(ev) =>
                update((s) => ({
                  ...s,
                  errors: s.errors.map((x) =>
                    x.id === e.id ? { ...x, notes: ev.target.value } : x,
                  ),
                }))
              }
            />
            <label className="check">
              <input
                type="checkbox"
                checked={e.corrected}
                onChange={(ev) =>
                  update((s) => ({
                    ...s,
                    errors: s.errors.map((x) =>
                      x.id === e.id
                        ? { ...x, corrected: ev.target.checked }
                        : x,
                    ),
                  }))
                }
              />
              <span>Misunderstanding corrected on retest</span>
            </label>
          </article>
        ))}
      </div>
    </>
  );
}

function Remediation({ state }: { state: AcademyState }) {
  const grouped = Object.entries(
    state.errors.reduce<Record<string, number>>((a, e) => {
      a[e.category] = (a[e.category] ?? 0) + 1;
      return a;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <PageTitle
        eyebrow="ADAPTIVE REMEDIATION"
        title="Your next assignment should match the error."
        description="The academy assigns a lesson, guided work, fresh questions, spaced review, and retest—not generic advice."
      />
      {grouped.length ? (
        <div className="remediation-grid">
          {grouped.map(([cat, n]) => {
            const domain =
              state.errors.find((e) => e.category === cat)?.topic ?? "Mixed";
            const r = remediationFor(cat, domain);
            return (
              <article key={cat}>
                <span className="number-badge">{n}</span>
                <p className="eyebrow">{domain}</p>
                <h2>{cat}</h2>
                <ol>
                  {r.assignments.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ol>
                <Link className="button" href="/practice/guided">
                  Start repair
                </Link>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty
          title="No repair assignments yet"
          copy="When you miss a question, its cause will generate a focused assignment."
          href="/questions"
          label="Practice now"
        />
      )}
    </>
  );
}

function Analytics({
  state,
  readiness = false,
}: {
  state: AcademyState;
  readiness?: boolean;
}) {
  const r = calculateReadiness(state);
  const domainTotals = state.attempts
    .flatMap((a) => Object.entries(a.domainScores))
    .reduce<Record<string, { sum: number; n: number }>>((acc, [d, s]) => {
      acc[d] ??= { sum: 0, n: 0 };
      acc[d].sum += s;
      acc[d].n++;
      return acc;
    }, {});
  if (readiness)
    return (
      <>
        <PageTitle
          eyebrow="MULTI-FACTOR READINESS"
          title={r.level}
          description="This estimate weighs essential lessons, flashcard recall, weekly assessments, timed mocks, and repaired errors. It does not guarantee passing."
        />
        <div className="readiness-hero">
          <div className="score-ring">
            <strong>{r.score}</strong>
            <span>/ 100</span>
          </div>
          <div>
            <h2>Evidence summary</h2>
            <p>
              Mock average: {r.mockAverage}% · Assessment average:{" "}
              {r.assessmentAverage}%
            </p>
            <p>{r.disclaimer}</p>
          </div>
        </div>
        <div className="gate-grid">
          {Object.entries(r.gates).map(([k, v]) => (
            <article className={v ? "met" : ""} key={k}>
              {v ? <CheckCircle2 /> : <Clock3 />}
              <h3>{k.replace(/([A-Z])/g, " $1")}</h3>
              <p>
                {v
                  ? "Evidence gate met."
                  : "Complete the recommended work to produce this evidence."}
              </p>
            </article>
          ))}
        </div>
      </>
    );
  return (
    <>
      <PageTitle
        eyebrow="PROGRESS ANALYTICS"
        title="See coverage, accuracy, speed, and consistency together."
        description="Only completed learner activity creates a metric; no score or trend is fabricated."
      />
      <div className="metric-grid">
        <article>
          <small>Lessons completed</small>
          <strong>
            {state.completedLessons.length}/{lessons.length}
          </strong>
          <ProgressBar
            value={(state.completedLessons.length / lessons.length) * 100}
            label="Lessons completed"
          />
        </article>
        <article>
          <small>Study time</small>
          <strong>
            {Math.floor(state.studyMinutes / 60)}h {state.studyMinutes % 60}m
          </strong>
          <p>{state.completedDays.length}/30 days complete</p>
        </article>
        <article>
          <small>Question attempts</small>
          <strong>{state.attempts.reduce((s, a) => s + a.total, 0)}</strong>
          <p>{state.attempts.length} sessions</p>
        </article>
        <article>
          <small>Errors corrected</small>
          <strong>
            {state.errors.filter((e) => e.corrected).length}/
            {state.errors.length}
          </strong>
          <p>Recurring errors need fresh retests.</p>
        </article>
      </div>
      <section className="panel">
        <h2>Accuracy by domain</h2>
        {Object.keys(domainTotals).length ? (
          Object.entries(domainTotals)
            .sort((a, b) => a[1].sum / a[1].n - b[1].sum / b[1].n)
            .map(([d, v]) => (
              <ProgressBar key={d} label={d} value={v.sum / v.n} />
            ))
        ) : (
          <Empty
            title="No domain scores yet"
            copy="Complete a quiz or assessment to populate this chart."
            href="/questions"
            label="Answer questions"
          />
        )}
      </section>
    </>
  );
}

function Glossary() {
  const [q, setQ] = useState("");
  const list = glossary
    .filter((g) =>
      `${g.term} ${g.plainDefinition}`.toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, 100);
  return (
    <>
      <PageTitle
        eyebrow={`${glossary.length} TERMS`}
        title="Translate the language before you code it."
        description="Each entry pairs a beginner definition with technical context, an example, and related study links."
      />
      <div className="filterbar">
        <label>
          <Search />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search the glossary"
          />
        </label>
      </div>
      <div className="glossary-list">
        {list.map((g) => (
          <details key={g.id}>
            <summary>
              <strong>{g.term}</strong>
              <span>{g.bodySystem}</span>
            </summary>
            <div>
              <p className="lead">{g.plainDefinition}</p>
              <p>
                <strong>Technical:</strong> {g.technicalDefinition}
              </p>
              <p>
                <strong>Example:</strong> {g.example}
              </p>
              <Link
                href={`/lessons/${lessons.find((l) => l.id === g.relatedLessons[0])?.slug}`}
              >
                Related lesson <ChevronRight />
              </Link>
            </div>
          </details>
        ))}
      </div>
    </>
  );
}

function GlobalSearch() {
  const [q, setQ] = useState("");
  const l = q
    ? lessons
        .filter((x) =>
          `${x.title} ${x.plainEnglish.join(" ")}`
            .toLowerCase()
            .includes(q.toLowerCase()),
        )
        .slice(0, 8)
    : [];
  const f = q
    ? flashcards
        .filter((x) =>
          `${x.front} ${x.back}`.toLowerCase().includes(q.toLowerCase()),
        )
        .slice(0, 8)
    : [];
  const g = q
    ? glossary
        .filter((x) =>
          `${x.term} ${x.plainDefinition}`
            .toLowerCase()
            .includes(q.toLowerCase()),
        )
        .slice(0, 8)
    : [];
  const qs = q
    ? questions
        .filter((x) =>
          `${x.stem} ${x.scenario}`.toLowerCase().includes(q.toLowerCase()),
        )
        .slice(0, 8)
    : [];
  return (
    <>
      <PageTitle
        eyebrow="GLOBAL SEARCH"
        title="Find the concept wherever it lives."
        description="Search lessons, flashcards, questions, glossary terms, laboratories, notes, and bookmarks."
      />
      <label className="big-search">
        <Search />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Try “modifier,” “index,” or “laterality”"
        />
      </label>
      {q && (
        <div className="search-results">
          {[
            ["Lessons", l],
            ["Flashcards", f],
            ["Glossary", g],
            ["Questions", qs],
          ].map(([name, items]) => (
            <section key={String(name)}>
              <h2>
                {String(name)} <span>{(items as unknown[]).length}</span>
              </h2>
              {(
                items as Array<Lesson | Flashcard | GlossaryTerm | Question>
              ).map((item) => (
                <article key={item.id}>
                  <strong>
                    {"title" in item
                      ? item.title
                      : "term" in item
                        ? item.term
                        : "front" in item
                          ? item.front
                          : item.stem}
                  </strong>
                  <p>
                    {"explainLikeNew" in item
                      ? item.explainLikeNew
                      : "plainDefinition" in item
                        ? item.plainDefinition
                        : "back" in item
                          ? item.back
                          : item.beginnerExplanation}
                  </p>
                </article>
              ))}
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function Tools({
  state,
  update,
  notes = false,
  bookmarks = false,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
  notes?: boolean;
  bookmarks?: boolean;
}) {
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [tutorQ, setTutorQ] = useState("");
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [running]);
  if (notes)
    return (
      <>
        <PageTitle
          eyebrow="PERSONAL NOTES"
          title="Keep short reminders in your own words."
          description="Notes stay on this device and are included only when you export progress."
        />
        <textarea
          className="notes-area"
          value={state.notes.daily ?? ""}
          onChange={(e) =>
            update((s) => ({
              ...s,
              notes: { ...s.notes, daily: e.target.value },
            }))
          }
          placeholder="What confused you? Which clue will you notice next time?"
        />
      </>
    );
  if (bookmarks)
    return (
      <>
        <PageTitle
          eyebrow="BOOKMARKS"
          title="Return to high-value review."
          description="Bookmarked items stay local to this device."
        />
        {state.bookmarks.length ? (
          <div>
            {state.bookmarks.map((b) => (
              <p key={b}>{b}</p>
            ))}
          </div>
        ) : (
          <Empty
            title="No bookmarks yet"
            copy="Bookmark lessons and practice items you want to revisit."
            href="/lessons"
            label="Browse lessons"
          />
        )}
      </>
    );
  const tutorResults = tutorQ
    ? lessons
        .filter((l) =>
          `${l.title} ${l.keyTerms.join(" ")}`
            .toLowerCase()
            .includes(tutorQ.toLowerCase()),
        )
        .slice(0, 3)
    : [];
  return (
    <>
      <PageTitle
        eyebrow="STUDY TOOLS"
        title="Protect focus and make the work easier to resume."
        description="Timers, notes, check-ins, confidence, tutor search, and reminders all work without a paid service."
      />
      <div className="tools-grid">
        <section className="panel timer-panel">
          <TimerReset />
          <h2>Focus timer</h2>
          <strong>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </strong>
          <div>
            <button className="button" onClick={() => setRunning(!running)}>
              {running ? "Pause" : "Start"}
            </button>
            <button
              className="button secondary"
              onClick={() => {
                setSeconds(25 * 60);
                setRunning(false);
              }}
            >
              Reset
            </button>
          </div>
        </section>
        <section className="panel">
          <h2>Daily check-in</h2>
          <label>
            How confident do you feel?
            <input
              type="range"
              min="1"
              max="5"
              value={state.confidence}
              onChange={(e) =>
                update((s) => ({ ...s, confidence: Number(e.target.value) }))
              }
            />
          </label>
          <p>
            {state.confidence}/5 — confidence is tracked beside accuracy, not
            instead of it.
          </p>
          <Link className="button secondary" href="/notes">
            What confused you?
          </Link>
        </section>
        <section className="panel tutor">
          <h2>Rule-based tutor</h2>
          <p>
            Ask for a concept. The tutor searches verified lessons and always
            returns a safe study path.
          </p>
          <label>
            <Search />
            <input
              value={tutorQ}
              onChange={(e) => setTutorQ(e.target.value)}
              placeholder="e.g., Excludes1 or modifier 25"
            />
          </label>
          {tutorResults.map((l) => (
            <div key={l.id}>
              <strong>Simple answer</strong>
              <p>{l.summary}</p>
              <strong>Why</strong>
              <p>{l.whyItMatters}</p>
              <strong>How to locate it</strong>
              <p>{l.codebookExercise}</p>
              <Link href={`/lessons/${l.slug}`}>Open lesson</Link>
            </div>
          ))}
          <small>
            This tutor does not provide official AAPC, medical, legal, payer, or
            billing advice.
          </small>
        </section>
        <section className="panel">
          <h2>Printable checklist</h2>
          <ul className="check-list">
            <li>Current approved books verified</li>
            <li>ID name matches confirmation</li>
            <li>Timing strategy practiced</li>
            <li>Error log reviewed</li>
            <li>Sleep and travel/technology planned</li>
          </ul>
          <button className="button secondary" onClick={() => window.print()}>
            Print checklist
          </button>
        </section>
      </div>
    </>
  );
}

function FinalMode({ hours48 = false }: { hours48?: boolean }) {
  const items = hours48
    ? [
        "Review only recurring errors and high-yield summaries.",
        "Confirm codebook organization and permitted materials.",
        "Practice the timing and flagging plan once.",
        "Answer a short confidence-building mixed set.",
        "Prepare ID, route or technology, food, water, and sleep.",
        "Do not open a major new chapter.",
      ]
    : [
        "Complete mixed, timed questions every day.",
        "Repair the three weakest domains first.",
        "Compare commonly confused modifiers side by side.",
        "Run codebook navigation sprints.",
        "Review the error log and retest corrected concepts.",
        "Complete the scheduled full mock early enough to recover.",
        "Protect sleep and a lighter final evening.",
      ];
  return (
    <>
      <PageTitle
        eyebrow={hours48 ? "FINAL 48 HOURS" : "FINAL SEVEN DAYS"}
        title={
          hours48
            ? "Protect recall, calm, and logistics."
            : "Shift from coverage to performance."
        }
        description={
          hours48
            ? "No major new chapters. The goal is reliable recall and a prepared exam environment."
            : "Lower-priority new content recedes; mixed questions, timing, weak-area repair, navigation, and rest increase."
        }
      />
      <div className="final-list">
        {items.map((x, i) => (
          <article key={x}>
            <span>{i + 1}</span>
            <p>{x}</p>
          </article>
        ))}
      </div>
      <Link className="button" href="/practice/guided">
        Start today’s limited review
      </Link>
    </>
  );
}

function ReadinessReport({ state }: { state: AcademyState }) {
  const r = calculateReadiness(state);
  const mock = state.attempts.filter((a) => a.type === "mock");
  const assess = state.attempts.filter((a) => a.type === "assessment");
  return (
    <>
      <PageTitle
        eyebrow="DAY 30 REPORT"
        title={r.level}
        description="A concise evidence report for final decisions. Readiness does not guarantee passing."
      />
      <div className="report">
        <section>
          <h2>Overall preparation status</h2>
          <div className="score-ring">
            <strong>{r.score}</strong>
            <span>/100</span>
          </div>
          <p>{r.disclaimer}</p>
        </section>
        <section>
          <h2>Completion evidence</h2>
          <dl>
            <div>
              <dt>Lessons</dt>
              <dd>
                {state.completedLessons.length}/{lessons.length}
              </dd>
            </div>
            <div>
              <dt>Study time</dt>
              <dd>
                {Math.floor(state.studyMinutes / 60)}h {state.studyMinutes % 60}
                m
              </dd>
            </div>
            <div>
              <dt>Flashcards reviewed</dt>
              <dd>{Object.keys(state.flashcardReviews).length}</dd>
            </div>
            <div>
              <dt>Weekly assessments</dt>
              <dd>
                {assess
                  .map((a) => Math.round((a.correct / a.total) * 100) + "%")
                  .join(", ") || "Not completed"}
              </dd>
            </div>
            <div>
              <dt>Mock exams</dt>
              <dd>
                {mock
                  .map((a) => Math.round((a.correct / a.total) * 100) + "%")
                  .join(", ") || "Not completed"}
              </dd>
            </div>
            <div>
              <dt>Recurring errors</dt>
              <dd>{state.errors.length}</dd>
            </div>
          </dl>
        </section>
        <section>
          <h2>Final strategy</h2>
          <ol>
            <li>Answer clear questions first and flag deliberate returns.</li>
            <li>Use answer choices to narrow the book and section.</li>
            <li>Never stop at an index; verify the main section and notes.</li>
            <li>Protect an average of about 2.4 minutes per question.</li>
            <li>Do not cram a major weak chapter in the final hours.</li>
          </ol>
        </section>
      </div>
    </>
  );
}

function Sources() {
  return (
    <>
      <PageTitle
        eyebrow={`${sourceRegistry.length} REGISTERED SOURCES`}
        title="Current authority first. Historical books second."
        description="Lessons and questions cite underlying concepts. Uploaded books enrich topic coverage but never replace current official guidance."
      />
      <div className="source-list">
        {sourceRegistry.map((s) => (
          <article key={s.id}>
            <div>
              <span
                className={`status ${s.status.toLowerCase().replaceAll(" ", "-")}`}
              >
                {s.status}
              </span>
              <span>{s.authorityLevel}</span>
            </div>
            <h2>{s.title}</h2>
            <p>
              {s.publisher} · {s.publicationYear} · Effective {s.effectiveYear}
            </p>
            <p>
              {s.topicsSupported.join(" · ") ||
                "Duplicate retained for audit only"}
            </p>
            <small>{s.permittedUse}</small>
            {s.url && (
              <Link href={s.url} target="_blank" rel="noreferrer">
                Open official source <ChevronRight />
              </Link>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

function UploadAdmin({
  state,
  update,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
}) {
  const [classification, setClassification] = useState("Unknown ownership");
  const [file, setFile] = useState<File | null>(null);
  const process = async () => {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "unknown";
    const supported = [
      "pdf",
      "docx",
      "txt",
      "md",
      "csv",
      "json",
      "xlsx",
      "png",
      "jpg",
      "jpeg",
      "zip",
      "epub",
    ].includes(ext);
    let text = "";
    if (["txt", "md", "csv", "json"].includes(ext))
      text = (await file.text()).slice(0, 100000);
    const keywords = [
      "ICD-10-CM",
      "CPT",
      "HCPCS",
      "modifier",
      "anatomy",
      "terminology",
      "compliance",
      "radiology",
      "pathology",
    ].filter((k) => new RegExp(k, "i").test(`${file.name} ${text}`));
    const report: UploadedMaterial = {
      id: `upload-${Date.now()}`,
      filename: file.name,
      fileType: ext,
      uploadDate: new Date().toISOString(),
      authorPublisher: "Not identified",
      classification,
      status: supported ? "Needs review" : "Unsupported",
      topics: keywords,
      warnings: [
        classification === "Unknown ownership"
          ? "Ownership must be resolved before publication"
          : "Review permitted use before publication",
        ext === "pdf" ||
        ext === "docx" ||
        ext === "xlsx" ||
        ext === "zip" ||
        ["png", "jpg", "jpeg"].includes(ext)
          ? "Complex extraction requires the trusted processing adapter; metadata queued"
          : "Text scanned for topic indicators",
      ],
      processingReport: `Recorded ${file.name} (${Math.round(file.size / 1024)} KB). Detected ${keywords.length} CPC topic indicators. New content remains inactive until source, code-year, coding, similarity, and editorial review.`,
    };
    update((s) => ({
      ...s,
      admin: { ...s.admin, uploadReports: [...s.admin.uploadReports, report] },
    }));
    setFile(null);
  };
  return (
    <>
      <PageTitle
        eyebrow="SUPPLEMENTAL MATERIALS"
        title="Ingest privately. Publish only after review."
        description="Supported: PDF, DOCX, TXT, Markdown, CSV, JSON, XLSX, readable images, EPUB, and ZIP. Source ownership classification is required."
      />
      <div className="upload-card">
        <FileUp />
        <label>
          Choose a resource
          <input
            type="file"
            accept=".pdf,.docx,.txt,.md,.csv,.json,.xlsx,.png,.jpg,.jpeg,.zip,.epub"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <label>
          Administrator source classification
          <select
            value={classification}
            onChange={(e) => setClassification(e.target.value)}
          >
            {[
              "Personally created",
              "Licensed",
              "Public domain",
              "Openly licensed",
              "Purchased textbook for private study",
              "Practice material for private study",
              "Permission granted",
              "Unknown ownership",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {file && (
          <p>
            <strong>{file.name}</strong> · {Math.round(file.size / 1024)} KB
          </p>
        )}
        <button className="button" disabled={!file} onClick={process}>
          Create processing report
        </button>
      </div>
      <section className="panel">
        <h2>Processing queue</h2>
        {state.admin.uploadReports.length ? (
          state.admin.uploadReports.map((r) => (
            <article className="upload-report" key={r.id}>
              <span className="status needs-verification">{r.status}</span>
              <h3>{r.filename}</h3>
              <p>{r.processingReport}</p>
              <p>
                <strong>Topics:</strong>{" "}
                {r.topics.join(", ") || "None automatically detected"}
              </p>
              <ul>
                {r.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </article>
          ))
        ) : (
          <Empty
            title="Queue is empty"
            copy="Uploaded material never becomes active automatically."
          />
        )}
      </section>
    </>
  );
}

function QuestionReview({
  state,
  update,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [status, setStatus] = useState("All");
  const reviewed = state.admin.questionReviews;
  const list = questions
    .filter(
      (q) =>
        status === "All" || (reviewed[q.id] ?? q.publicationStatus) === status,
    )
    .slice(0, 250);
  const q = list[idx % Math.max(1, list.length)];
  if (!q)
    return (
      <Empty title="No questions match" copy="Change the review filter." />
    );
  const set = (
    value:
      "Approved" | "Rejected" | "Retired" | "Outdated" | "Needs coding review",
  ) =>
    update((s) => ({
      ...s,
      admin: {
        ...s.admin,
        questionReviews: { ...s.admin.questionReviews, [q.id]: value },
      },
    }));
  const itemAttempts = state.attempts.filter((attempt) =>
    attempt.questionIds.includes(q.id),
  );
  const correctAttempts = itemAttempts.filter((attempt) =>
    scoreAnswer(q, attempt.answers[q.id] ?? []),
  ).length;
  const reports = state.admin.learnerReports.filter(
    (report) => report.questionId === q.id,
  );
  return (
    <>
      <PageTitle
        eyebrow="ADMINISTRATIVE REVIEW"
        title="Inspect the complete reasoning record."
        description="Edit, approve, reject, retire, mark outdated, add sources, revise tags, and schedule revalidation before publication."
      />
      <div className="filterbar">
        <select
          aria-label="Review status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setIdx(0);
          }}
        >
          <option>All</option>
          <option>Approved</option>
          <option>Needs coding review</option>
          <option>Rejected</option>
          <option>Retired</option>
          <option>Outdated</option>
        </select>
        <span>
          {idx + 1} of {list.length}
        </span>
      </div>
      <div className="review-layout">
        <section className="question-card">
          <div className="question-meta">
            <span>{reviewed[q.id] ?? q.publicationStatus}</span>
            <span>{q.domain}</span>
            <span>Level {q.difficulty}</span>
            <span>{q.codeYear}</span>
          </div>
          <p>{q.scenario}</p>
          <h2>{q.stem}</h2>
          {q.options.map((o) => (
            <div
              className={`review-option ${o.isCorrect ? "correct" : ""}`}
              key={o.id}
            >
              <strong>
                {o.id}. {o.text}
              </strong>
              <small>{o.explanation}</small>
              <em>{o.misconception}</em>
            </div>
          ))}
          <h3>Reasoning</h3>
          <ol>
            {q.reasoningSteps.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
          <p>
            <strong>Sources:</strong> {q.sourceIds.join(", ")}
          </p>
          <div className="feedback-grid">
            <div>
              <small>Local attempts</small>
              <strong>{itemAttempts.length}</strong>
            </div>
            <div>
              <small>Observed difficulty</small>
              <strong>
                {itemAttempts.length
                  ? `${Math.round((correctAttempts / itemAttempts.length) * 100)}% correct`
                  : "Awaiting pilot data"}
              </strong>
            </div>
            <div>
              <small>Average response time</small>
              <strong>
                {itemAttempts.length
                  ? `${Math.round(
                      itemAttempts.reduce(
                        (sum, attempt) => sum + attempt.seconds / attempt.total,
                        0,
                      ) / itemAttempts.length,
                    )} sec`
                  : "Awaiting pilot data"}
              </strong>
            </div>
            <div>
              <small>Learner reports</small>
              <strong>{reports.length}</strong>
            </div>
          </div>
          {reports.length > 0 && (
            <section className="panel">
              <h3>Report queue</h3>
              {reports.map((report) => (
                <p key={`${report.date}-${report.note}`}>{report.note}</p>
              ))}
            </section>
          )}
        </section>
        <aside className="review-sidebar">
          <h3>Quality checks</h3>
          {[
            "Schema valid",
            "Answer choices valid",
            "Explanation consistent",
            "Source provenance present",
            "Code year present",
            "No exact duplicate",
            "Reading level reviewed",
            "Single best answer",
            "Distractors plausible",
            "Publication state explicit",
          ].map((x) => (
            <div key={x}>
              <CheckCircle2 />
              {x}
            </div>
          ))}
          <label>
            Reviewer comment
            <textarea placeholder="Add a revision note" />
          </label>
          <button className="button" onClick={() => set("Approved")}>
            Approve
          </button>
          <button
            className="button secondary"
            onClick={() => set("Needs coding review")}
          >
            Needs coding review
          </button>
          <button className="button danger" onClick={() => set("Rejected")}>
            Reject
          </button>
          <button className="text-button" onClick={() => set("Retired")}>
            Retire
          </button>
          <button className="text-button" onClick={() => set("Outdated")}>
            Mark outdated
          </button>
        </aside>
      </div>
      <div className="lab-actions">
        <button
          className="button secondary"
          onClick={() => setIdx(Math.max(0, idx - 1))}
        >
          <ChevronLeft />
          Previous
        </button>
        <button
          className="button"
          onClick={() => setIdx((idx + 1) % list.length)}
        >
          Next
          <ChevronRight />
        </button>
      </div>
    </>
  );
}

function Coverage() {
  const rows = [...new Set(questions.map((q) => q.domain))].map((d) => {
    const qs = questions.filter((q) => q.domain === d);
    return {
      domain: d,
      count: qs.length,
      advanced: qs.filter((q) => q.difficulty >= 4).length,
      navigation: qs.filter((q) =>
        /codebook|main-term|checked next|timed lookup/i.test(q.format),
      ).length,
      status: qs.length >= 30 ? "Covered" : "Gap",
    };
  });
  return (
    <>
      <PageTitle
        eyebrow="CONTENT COVERAGE MATRIX"
        title="See what is deep, thin, slow, or repetitive."
        description="Counts pair domain, difficulty, format, codebook, expected response time, common mistake, year, and validation state."
      />
      <div className="coverage-summary">
        <span>
          <strong>{questions.length}</strong>Total questions
        </span>
        <span>
          <strong>{questions.filter((q) => q.difficulty <= 2).length}</strong>
          Beginner
        </span>
        <span>
          <strong>{questions.filter((q) => q.difficulty === 3).length}</strong>
          Intermediate
        </span>
        <span>
          <strong>{questions.filter((q) => q.difficulty >= 4).length}</strong>
          Advanced
        </span>
        <span>
          <strong>{exercises.length}</strong>Codebook drills
        </span>
        <span>
          <strong>{topicQuizzes.length}</strong>Topic quizzes
        </span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Domain</th>
              <th>Questions</th>
              <th>Advanced</th>
              <th>Navigation</th>
              <th>Year</th>
              <th>Validation</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.domain}>
                <td>{r.domain}</td>
                <td>{r.count}</td>
                <td>{r.advanced}</td>
                <td>{r.navigation}</td>
                <td>2026 / evergreen</td>
                <td>
                  <span className="status current">{r.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="panel">
        <h2>Automated gap rules</h2>
        <ul className="check-list">
          <li>
            {
              questions.filter(
                (q) => q.domain === "Modifiers" && q.difficulty >= 4,
              ).length
            }{" "}
            advanced modifier questions.
          </li>
          <li>
            {
              questions.filter((q) =>
                q.subdomain.toLowerCase().includes("cardiovascular"),
              ).length
            }{" "}
            cardiovascular scenarios.
          </li>
          <li>
            {questions.filter((q) => q.domain === "Coding guidelines").length}{" "}
            instructional-note questions.
          </li>
          <li>
            {questions.filter((q) => q.format === "timed lookup").length} timed
            lookup items.
          </li>
          <li>
            Exact duplicate stems are rejected by the validation command before
            publication.
          </li>
        </ul>
      </section>
    </>
  );
}

function SettingsPage({
  state,
  update,
}: {
  state: AcademyState;
  update: (f: (s: AcademyState) => AcademyState) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const download = () => {
    const blob = new Blob([repository.export(state)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cpc-academy-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importFile = async (file: File) => {
    try {
      const next = repository.import(await file.text());
      repository.save(next);
      window.location.reload();
    } catch {
      alert("This file is not a valid CPC Academy progress export.");
    }
  };
  return (
    <>
      <PageTitle
        eyebrow="APPLICATION SETTINGS"
        title="Make the academy comfortable and portable."
        description="Your secret Saheedah link automatically syncs progress across devices, while export remains available as a personal backup."
      />
      <div className="settings-list">
        <section>
          <div>
            <h2>Appearance</h2>
            <p>Choose theme, readable text size, and motion preference.</p>
          </div>
          <div className="setting-controls">
            <div className="segmented">
              {[
                ["light", Sun],
                ["dark", Moon],
                ["system", Settings],
              ].map(([x, Icon]) => (
                <button
                  className={state.settings.theme === x ? "active" : ""}
                  key={String(x)}
                  onClick={() =>
                    update((s) => ({
                      ...s,
                      settings: {
                        ...s.settings,
                        theme: x as "light" | "dark" | "system",
                      },
                    }))
                  }
                >
                  <Icon />
                  {String(x)}
                </button>
              ))}
            </div>
            <label>
              Text size
              <input
                type="range"
                min="0.85"
                max="1.3"
                step="0.05"
                value={state.settings.textScale}
                onChange={(e) =>
                  update((s) => ({
                    ...s,
                    settings: {
                      ...s.settings,
                      textScale: Number(e.target.value),
                    },
                  }))
                }
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={state.settings.reducedMotion}
                onChange={(e) =>
                  update((s) => ({
                    ...s,
                    settings: {
                      ...s.settings,
                      reducedMotion: e.target.checked,
                    },
                  }))
                }
              />
              <span>Reduce motion</span>
            </label>
          </div>
        </section>
        <section>
          <div>
            <h2>Progress data</h2>
            <p>
              Progress saves locally first and syncs through the secret link.
              You can also export a complete JSON backup or import an earlier
              backup.
            </p>
          </div>
          <div className="setting-controls">
            <button className="button secondary" onClick={download}>
              <Download />
              Export
            </button>
            <input
              ref={inputRef}
              hidden
              type="file"
              accept="application/json"
              onChange={(e) =>
                e.target.files?.[0] && importFile(e.target.files[0])
              }
            />
            <button
              className="button secondary"
              onClick={() => inputRef.current?.click()}
            >
              <Upload />
              Import
            </button>
            <button
              className="button danger"
              onClick={() => {
                if (
                  confirm(
                    "Delete all CPC Academy progress on this device? This cannot be undone unless you exported a backup.",
                  )
                ) {
                  repository.reset();
                  window.location.reload();
                }
              }}
            >
              Reset progress
            </button>
          </div>
        </section>
      </div>
    </>
  );
}

function InfoPage({ type }: { type: "privacy" | "disclaimers" }) {
  if (type === "privacy")
    return (
      <>
        <PageTitle
          eyebrow="PRIVACY"
          title="Your first version does not need an account."
          description="Progress saves locally and syncs to a private cloud record protected by Saheedah’s secret link. No advertising, analytics, or unnecessary tracking scripts are present."
        />
        <div className="prose">
          <h2>What is stored</h2>
          <p>
            Your profile preferences, lesson progress, study minutes, flashcard
            schedule, quiz and mock attempts, error log, notes, bookmarks,
            confidence, settings, review decisions, and upload metadata.
          </p>
          <h2>Where it is stored</h2>
          <p>
            On this device in browser local storage and, when the secret link is
            used, in the academy’s cloud database. The database stores only a
            one-way hash of the secret link key—not the key itself.
          </p>
          <h2>Keep the link private</h2>
          <p>
            Anyone who receives the complete secret link can open and update the
            same progress record. Share it only with Saheedah and trusted family
            members.
          </p>
          <h2>Your controls</h2>
          <p>
            Settings lets you export a readable JSON backup, import a valid
            backup, or reset the copy saved on the current device after
            confirmation.
          </p>
          <h2>What not to enter</h2>
          <p>
            Do not enter patient names, dates of birth, record numbers, or any
            sensitive medical information. CPC Academy is for education, not
            patient work.
          </p>
        </div>
      </>
    );
  return (
    <>
      <PageTitle
        eyebrow="EDUCATIONAL NOTICES"
        title="Know exactly what this academy is—and is not."
        description="These notices appear throughout the product because exam policy and coding guidance change."
      />
      <div className="prose">
        <ul className="notice-list">
          {notices.map((n) => (
            <li key={n}>
              <ShieldCheck />
              {n}
            </li>
          ))}
        </ul>
        <h2>Trademarks and code systems</h2>
        <p>
          AAPC and CPC are trademarks of AAPC. CPT is a registered trademark of
          the American Medical Association. This application does not reproduce
          proprietary CPT descriptors and does not substitute for official
          current codebooks.
        </p>
        <h2>Educational scope</h2>
        <p>
          Lessons and questions teach concepts, documentation reading,
          navigation, and original scenarios. They are not official AAPC exam
          questions, medical advice, legal advice, payer policy, billing advice,
          or a guarantee of certification.
        </p>
      </div>
    </>
  );
}

export function AcademyApp({ path }: { path: string }) {
  const { state, update, loaded, syncStatus, syncToken } = useAcademyState();
  if (path === "/") return <LoveCover />;
  if (path === "/welcome")
    return (
      <Welcome state={state} syncStatus={syncStatus} syncToken={syncToken} />
    );
  if (!loaded)
    return (
      <div className="loading">
        <span />
        <p>Preparing your academy…</p>
      </div>
    );
  let page: React.ReactNode;
  if (path === "/onboarding")
    page = <Onboarding state={state} update={update} />;
  else if (path === "/dashboard") page = <Dashboard state={state} />;
  else if (path === "/study-plan")
    page = <StudyPlan state={state} update={update} />;
  else if (path === "/today") page = <Today state={state} update={update} />;
  else if (path.startsWith("/lessons"))
    page = <LessonLibrary path={path} state={state} update={update} />;
  else if (path === "/codebook-lab") page = <CodebookLab />;
  else if (path === "/codebook-setup") page = <CodebookLab setup />;
  else if (path === "/flashcards")
    page = <Flashcards state={state} update={update} />;
  else if (path === "/questions")
    page = <QuestionBank state={state} update={update} />;
  else if (path === "/practice/guided")
    page = <Practice state={state} update={update} />;
  else if (path === "/practice/custom")
    page = <QuestionBank state={state} update={update} custom />;
  else if (path === "/assessments")
    page = <AssessmentsPage state={state} update={update} />;
  else if (path === "/mock-exams")
    page = <AssessmentsPage state={state} update={update} mocks />;
  else if (path === "/errors")
    page = <ErrorLog state={state} update={update} />;
  else if (path === "/remediation") page = <Remediation state={state} />;
  else if (path === "/analytics/progress") page = <Analytics state={state} />;
  else if (path === "/analytics/readiness")
    page = <Analytics state={state} readiness />;
  else if (path === "/glossary") page = <Glossary />;
  else if (path === "/search") page = <GlobalSearch />;
  else if (path === "/tools") page = <Tools state={state} update={update} />;
  else if (path === "/notes")
    page = <Tools state={state} update={update} notes />;
  else if (path === "/bookmarks")
    page = <Tools state={state} update={update} bookmarks />;
  else if (path === "/final-seven-days") page = <FinalMode />;
  else if (path === "/final-48-hours") page = <FinalMode hours48 />;
  else if (path === "/readiness-report")
    page = <ReadinessReport state={state} />;
  else if (path === "/sources") page = <Sources />;
  else if (path === "/admin/uploads")
    page = <UploadAdmin state={state} update={update} />;
  else if (path === "/admin/questions")
    page = <QuestionReview state={state} update={update} />;
  else if (path === "/admin/content") page = <Sources />;
  else if (path === "/admin/coverage") page = <Coverage />;
  else if (path === "/settings")
    page = <SettingsPage state={state} update={update} />;
  else if (path === "/privacy") page = <InfoPage type="privacy" />;
  else if (path === "/disclaimers") page = <InfoPage type="disclaimers" />;
  else
    page = (
      <Empty
        title="Page not found"
        copy="This route is not part of the academy."
        href="/dashboard"
        label="Go to dashboard"
      />
    );
  return (
    <Layout state={state} syncStatus={syncStatus}>
      {page}
    </Layout>
  );
}

function routeFromHash() {
  if (typeof window === "undefined") return "/";
  const route = window.location.hash.slice(1);
  return route.startsWith("/") ? route.split("?")[0] : "/";
}

export function StaticAcademyApp() {
  const [path, setPath] = useState(routeFromHash);

  useEffect(() => {
    const syncRoute = () => setPath(routeFromHash());
    window.addEventListener("hashchange", syncRoute);
    return () => window.removeEventListener("hashchange", syncRoute);
  }, []);

  return <AcademyApp path={path} />;
}
