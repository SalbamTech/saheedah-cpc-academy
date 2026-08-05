import { academyStateSchema } from "./schemas";
import type {
  AcademyState,
  Attempt,
  ErrorLogEntry,
  FlashcardReview,
  UploadedMaterial,
} from "./types";

export const SYNC_API_URL =
  "https://cpc-academy-30-day.abdulfatahkayode.chatgpt.site/api/sync/progress";
export const PUBLIC_ACADEMY_URL =
  "https://salbamtech.github.io/saheedah-cpc-academy/";
const TOKEN_STORAGE_KEY = "cpc-academy:sync-token";
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,160}$/;

export type SyncPhase =
  "local" | "connecting" | "saving" | "synced" | "offline" | "error";

export interface SyncStatus {
  enabled: boolean;
  phase: SyncPhase;
  lastSyncedAt?: string;
  message: string;
}

interface CloudProgressResponse {
  found: boolean;
  state?: AcademyState;
  revision: number;
  updatedAt?: string;
}

export interface CloudSaveResponse {
  saved: boolean;
  revision: number;
  updatedAt: string;
  conflictState?: AcademyState;
}

function isValidToken(value: string | null): value is string {
  return Boolean(value && TOKEN_PATTERN.test(value));
}

export function resolveSyncToken() {
  if (typeof window === "undefined") return null;
  const fromUrl = new URLSearchParams(window.location.search).get("sync");
  if (isValidToken(fromUrl)) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, fromUrl);
    return fromUrl;
  }
  const stored = window.localStorage.getItem(TOKEN_STORAGE_KEY);
  return isValidToken(stored) ? stored : null;
}

export function buildSecretSyncLink(token: string) {
  return `${PUBLIC_ACADEMY_URL}?sync=${encodeURIComponent(token)}`;
}

async function requestCloud(
  token: string,
  init: RequestInit,
  timeoutMs = 12_000,
) {
  return fetch(SYNC_API_URL, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export async function loadCloudProgress(
  token: string,
): Promise<CloudProgressResponse> {
  const response = await requestCloud(token, { method: "GET" });
  if (!response.ok)
    throw new Error(`Cloud progress read failed: ${response.status}`);
  const payload = (await response.json()) as CloudProgressResponse;
  if (payload.found) {
    const parsed = academyStateSchema.safeParse(payload.state);
    if (!parsed.success) throw new Error("Cloud progress is invalid");
    payload.state = parsed.data as AcademyState;
  }
  return payload;
}

export async function saveCloudProgress(
  token: string,
  state: AcademyState,
  revision: number,
): Promise<CloudSaveResponse> {
  const response = await requestCloud(token, {
    method: "PUT",
    body: JSON.stringify({ state, revision }),
  });
  const payload = (await response.json()) as {
    saved?: boolean;
    revision?: number;
    updatedAt?: string;
    state?: unknown;
  };
  if (response.status === 409 && payload.state) {
    const parsed = academyStateSchema.safeParse(payload.state);
    if (!parsed.success) throw new Error("Cloud conflict record is invalid");
    return {
      saved: false,
      revision: payload.revision ?? revision,
      updatedAt: payload.updatedAt ?? new Date().toISOString(),
      conflictState: parsed.data as AcademyState,
    };
  }
  if (!response.ok || !payload.saved)
    throw new Error(`Cloud progress write failed: ${response.status}`);
  return {
    saved: true,
    revision: payload.revision ?? revision + 1,
    updatedAt: payload.updatedAt ?? new Date().toISOString(),
  };
}

function uniqueStrings(...groups: string[][]) {
  return [...new Set(groups.flat())];
}

function uniqueNumbers(...groups: number[][]) {
  return [...new Set(groups.flat())].sort((a, b) => a - b);
}

function mergeById<T extends { id: string }>(remote: T[], local: T[]) {
  return [
    ...new Map([...remote, ...local].map((item) => [item.id, item])).values(),
  ];
}

function mergeAttempts(remote: Attempt[], local: Attempt[]) {
  return mergeById(remote, local).sort((a, b) =>
    a.completedAt.localeCompare(b.completedAt),
  );
}

function mergeFlashcards(
  remote: Record<string, FlashcardReview>,
  local: Record<string, FlashcardReview>,
) {
  const merged = { ...remote };
  Object.entries(local).forEach(([id, review]) => {
    const existing = merged[id];
    if (
      !existing ||
      review.repetitions > existing.repetitions ||
      (review.repetitions === existing.repetitions &&
        review.dueDate >= existing.dueDate)
    )
      merged[id] = review;
  });
  return merged;
}

function mergeErrors(remote: ErrorLogEntry[], local: ErrorLogEntry[]) {
  const merged = new Map(remote.map((item) => [item.id, item]));
  local.forEach((item) => {
    const existing = merged.get(item.id);
    merged.set(item.id, {
      ...existing,
      ...item,
      corrected: Boolean(existing?.corrected || item.corrected),
    });
  });
  return [...merged.values()];
}

function mergeUploads(remote: UploadedMaterial[], local: UploadedMaterial[]) {
  return mergeById(remote, local);
}

function hasMeaningfulProgress(state: AcademyState) {
  return Boolean(
    state.profile ||
    state.completedLessons.length ||
    state.completedDays.length ||
    state.attempts.length ||
    Object.keys(state.flashcardReviews).length ||
    state.studyMinutes,
  );
}

export function mergeAcademyStates(
  local: AcademyState,
  remote: AcademyState,
): AcademyState {
  const localHasProgress = hasMeaningfulProgress(local);
  return {
    ...remote,
    ...local,
    profile: local.profile ?? remote.profile,
    completedLessons: uniqueStrings(
      remote.completedLessons,
      local.completedLessons,
    ),
    completedDays: uniqueNumbers(remote.completedDays, local.completedDays),
    studyMinutes: Math.max(remote.studyMinutes, local.studyMinutes),
    attempts: mergeAttempts(remote.attempts, local.attempts),
    flashcardReviews: mergeFlashcards(
      remote.flashcardReviews,
      local.flashcardReviews,
    ),
    errors: mergeErrors(remote.errors, local.errors),
    bookmarks: uniqueStrings(remote.bookmarks, local.bookmarks),
    notes: { ...remote.notes, ...local.notes },
    confidence: localHasProgress ? local.confidence : remote.confidence,
    lastStudyDate:
      [remote.lastStudyDate, local.lastStudyDate]
        .filter((value): value is string => Boolean(value))
        .sort()
        .at(-1) ?? undefined,
    checkIns: [
      ...new Map(
        [...remote.checkIns, ...local.checkIns].map((item) => [
          `${item.date}:${item.minutes}:${item.confused}`,
          item,
        ]),
      ).values(),
    ],
    settings: localHasProgress ? local.settings : remote.settings,
    admin: {
      questionReviews: {
        ...remote.admin.questionReviews,
        ...local.admin.questionReviews,
      },
      uploadReports: mergeUploads(
        remote.admin.uploadReports,
        local.admin.uploadReports,
      ),
      learnerReports: [
        ...new Map(
          [...remote.admin.learnerReports, ...local.admin.learnerReports].map(
            (item) => [`${item.questionId}:${item.date}:${item.note}`, item],
          ),
        ).values(),
      ],
    },
  };
}
