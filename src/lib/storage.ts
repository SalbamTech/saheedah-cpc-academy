"use client";
import { academyStateSchema } from "./schemas";
import type { AcademyState } from "./types";

export const EMPTY_STATE: AcademyState = { version: 1, completedLessons: [], completedDays: [], studyMinutes: 0, attempts: [], flashcardReviews: {}, errors: [], bookmarks: [], notes: {}, confidence: 3, checkIns: [], settings: { theme: "system", textScale: 1, reducedMotion: false, notifications: false }, admin: { questionReviews: {}, uploadReports: [], learnerReports: [] } };
export interface AcademyRepository { load(): AcademyState; save(state: AcademyState): void; export(state: AcademyState): string; import(serialized: string): AcademyState; reset(): AcademyState; }
export class LocalAcademyRepository implements AcademyRepository {
  private key = "cpc-academy:v1";
  load(): AcademyState { if (typeof window === "undefined") return EMPTY_STATE; const raw = window.localStorage.getItem(this.key); if (!raw) return structuredClone(EMPTY_STATE); const parsed = academyStateSchema.safeParse(JSON.parse(raw)); return parsed.success ? parsed.data as AcademyState : structuredClone(EMPTY_STATE); }
  save(state: AcademyState) { if (typeof window !== "undefined") window.localStorage.setItem(this.key, JSON.stringify(state)); }
  export(state: AcademyState) { return JSON.stringify({ exportedAt: new Date().toISOString(), product: "CPC Academy", data: state }, null, 2); }
  import(serialized: string) { const wrapper = JSON.parse(serialized); const candidate = wrapper.data ?? wrapper; return academyStateSchema.parse(candidate) as AcademyState; }
  reset() { if (typeof window !== "undefined") window.localStorage.removeItem(this.key); return structuredClone(EMPTY_STATE); }
}

