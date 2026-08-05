import { describe, expect, it } from "vitest";
import { LocalAcademyRepository, EMPTY_STATE } from "@/src/lib/storage";

describe("local persistence", () => {
  it("saves, loads, exports, imports, and resets validated state", () => {
    const repo = new LocalAcademyRepository();
    const state = { ...EMPTY_STATE, studyMinutes: 125, completedDays: [1] };
    repo.save(state);
    expect(repo.load().studyMinutes).toBe(125);
    const exported = repo.export(state);
    expect(repo.import(exported).completedDays).toEqual([1]);
    repo.reset();
    expect(repo.load().studyMinutes).toBe(0);
  });
  it("rejects invalid imports", () => {
    const repo = new LocalAcademyRepository();
    expect(() => repo.import('{"version":2}')).toThrow();
  });
});
